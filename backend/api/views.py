import json
import logging
import os
import re
import uuid
from datetime import date, datetime, timedelta, timezone

import jwt
import requests
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import PlotHistory
from .serializers import ChatHistorySessionSerializer, ChatRequestSerializer, ChatResponseSerializer

logger = logging.getLogger(__name__)

SUPPORTED_VIS_TYPES = {"line", "bar", "area", "pie", "scatter", "kpi"}
MEASURE_ALIASES = [
    (["revenue", "sales", "arr", "mrr"], "FinancialKpiMonthly.revenue", "Revenue"),
    (["cogs", "cost of goods"], "FinancialKpiMonthly.cogs", "COGS"),
    (["opex", "operating expense"], "FinancialKpiMonthly.opex", "OPEX"),
    (["gross profit"], "FinancialKpiMonthly.grossProfit", "Gross Profit"),
    (["net profit", "profit", "net income", "earnings", "margin"], "FinancialKpiMonthly.netProfit", "Net Profit"),
    (["customers", "customer", "users", "accounts"], "FinancialKpiMonthly.customers", "Customers"),
    (["churn"], "FinancialKpiMonthly.churnRate", "Churn Rate"),
]
INTENT_PROMPT = (
    "You generate chart specs for a finance analytics demo.\n"
    "Data is in Cube.js with schema:\n"
    "- Cube name: FinancialKpiMonthly\n"
    "- Dimension: FinancialKpiMonthly.month (time, month granularity)\n"
    "- Measures: FinancialKpiMonthly.revenue, FinancialKpiMonthly.cogs, FinancialKpiMonthly.opex, "
    "FinancialKpiMonthly.grossProfit, FinancialKpiMonthly.netProfit, FinancialKpiMonthly.customers, FinancialKpiMonthly.churnRate\n"
    "Return a single JSON object with keys:\n"
    "- reply: string\n"
    "- cubeQuery: Cube query object\n"
    "- visualization: object with keys type, title, x, y, series, options, groupBy as needed\n"
    "Allowed chart types: line, bar, area, pie, scatter, kpi.\n"
    "Rules:\n"
    "- Non-KPI charts must include either y or series.\n"
    "- line/bar/area/scatter should usually use x='FinancialKpiMonthly.month'.\n"
    "- pie can use groupBy='FinancialKpiMonthly.month' with y for month share.\n"
    "- scatter should use x and y.\n"
    "- Use visualization.options for variants like stacked or donut.\n"
    "- Use only the schema fields above.\n"
    "- Output JSON only."
)


def _generate_cube_token() -> str:
    secret = os.environ.get("CUBEJS_API_SECRET") or ""
    if not secret:
        raise RuntimeError("CUBEJS_API_SECRET is not set")

    now = datetime.now(timezone.utc)
    payload = {
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=8)).timestamp()),
        "sub": "frontend",
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def _first_of_month(value: date) -> date:
    return date(value.year, value.month, 1)


def _add_months(value: date, months: int) -> date:
    year = value.year + (value.month - 1 + months) // 12
    month = (value.month - 1 + months) % 12 + 1
    return date(year, month, 1)


def _detect_chart_type(message: str, measures: list[str]) -> str:
    if any(token in message for token in ["pie", "donut", "share", "distribution", "composition"]):
        return "pie"
    if any(token in message for token in ["scatter", "correlation", "relationship"]):
        return "scatter"
    if any(token in message for token in ["area", "filled"]):
        return "area"
    if any(token in message for token in ["bar", "column"]):
        return "bar"
    if any(token in message for token in ["kpi", "latest", "current", "today", "now"]) and len(measures) == 1:
        return "kpi"
    return "line"


def _build_time_dimension(months: int | None) -> dict:
    time_dimension = {"dimension": "FinancialKpiMonthly.month", "granularity": "month"}
    if months and months > 0:
        end = _first_of_month(date.today())
        start = _add_months(end, -(months - 1))
        time_dimension["dateRange"] = [start.isoformat(), end.isoformat()]
    return time_dimension


def _heuristic_intent(message: str) -> dict:
    normalized_message = message.lower()
    month_match = re.search(r"(?:last|past)\s+(\d+)\s+months?", normalized_message)
    year_match = re.search(r"(?:last|past)\s+(\d+)\s+years?", normalized_message)
    months = int(month_match.group(1)) if month_match else (int(year_match.group(1)) * 12 if year_match else None)

    measures: list[str] = []
    labels: dict[str, str] = {}
    for keys, measure, label in MEASURE_ALIASES:
        if any(key in normalized_message for key in keys):
            measures.append(measure)
            labels[measure] = label

    if not measures:
        return {
            "reply": "Ask about revenue, net profit, customers, churn, COGS, or OPEX and I’ll generate a chart.",
        }

    chart_type = _detect_chart_type(normalized_message, measures)
    time_dimension = _build_time_dimension(months)
    cube_query: dict = {"measures": measures, "timeDimensions": [time_dimension]}

    if chart_type == "kpi":
        cube_query["order"] = {"FinancialKpiMonthly.month": "desc"}
        cube_query["limit"] = 1
    else:
        cube_query["order"] = {"FinancialKpiMonthly.month": "asc"}

    if chart_type == "pie":
        visualization: dict = {
            "type": "pie",
            "title": labels.get(measures[0], "Distribution"),
            "groupBy": "FinancialKpiMonthly.month",
            "y": measures[0],
            "options": {"donut": "donut" in normalized_message},
        }
    elif chart_type == "scatter":
        x_measure = "FinancialKpiMonthly.customers" if len(measures) == 1 else measures[0]
        y_measure = measures[0] if len(measures) == 1 else measures[1]
        cube_query["measures"] = list(dict.fromkeys([x_measure, y_measure]))
        cube_query.pop("timeDimensions", None)
        cube_query["order"] = {y_measure: "asc"}
        visualization = {
            "type": "scatter",
            "title": f"{labels.get(y_measure, y_measure)} vs {labels.get(x_measure, x_measure)}",
            "x": x_measure,
            "y": y_measure,
        }
    else:
        visualization = {
            "type": chart_type,
            "title": " vs ".join(labels.get(measure, measure) for measure in measures) + ("" if chart_type == "kpi" else " (Monthly)"),
            "x": "FinancialKpiMonthly.month" if chart_type != "kpi" else None,
        }
        if len(measures) == 1:
            visualization["y"] = measures[0]
        else:
            visualization["series"] = [{"y": measure, "label": labels.get(measure, measure)} for measure in measures]
            visualization["options"] = {"stacked": "stack" in normalized_message and chart_type in {"bar", "area"}}

    reply = "Generated a finance chart."
    if months:
        reply = f"Generated a chart for the last {months} months."

    return {
        "reply": reply,
        "cubeQuery": cube_query,
        "visualization": {key: value for key, value in visualization.items() if value is not None},
    }


def _is_valid_reply(value: object) -> bool:
    if not isinstance(value, str):
        return False
    normalized = value.strip().lower()
    return bool(normalized) and normalized not in {"undefined", "null", "none", "[object object]"}


def _normalize_series(value: object) -> list[dict]:
    if not isinstance(value, list):
        return []
    series: list[dict] = []
    for item in value:
        if isinstance(item, dict) and isinstance(item.get("y"), str):
            normalized = {"y": item["y"]}
            if isinstance(item.get("label"), str):
                normalized["label"] = item["label"]
            if isinstance(item.get("color"), str):
                normalized["color"] = item["color"]
            series.append(normalized)
    return series


def _normalize_visualization(value: object) -> dict | None:
    if not isinstance(value, dict):
        return None

    vis_type = value.get("type")
    if not isinstance(vis_type, str) or vis_type not in SUPPORTED_VIS_TYPES:
        return None

    visualization: dict[str, object] = {"type": vis_type}
    for key in ("x", "y", "title", "groupBy"):
        if isinstance(value.get(key), str) and value[key].strip():
            visualization[key] = value[key].strip()

    series = _normalize_series(value.get("series"))
    if series:
        visualization["series"] = series

    if isinstance(value.get("options"), dict):
        visualization["options"] = value["options"]

    if vis_type == "kpi":
        return visualization if visualization.get("y") or series else None
    if vis_type == "pie":
        return visualization if visualization.get("y") and (visualization.get("groupBy") or visualization.get("x")) else None
    if vis_type == "scatter":
        return visualization if visualization.get("x") and visualization.get("y") else None
    return visualization if (visualization.get("y") or series) and visualization.get("x") else None


def _normalize_intent_payload(payload: object) -> dict | None:
    if not isinstance(payload, dict):
        return None

    cube_query = payload.get("cubeQuery")
    visualization = _normalize_visualization(payload.get("visualization"))
    if isinstance(cube_query, dict) and not visualization:
        return None

    intent: dict[str, object] = {}
    if _is_valid_reply(payload.get("reply")):
        intent["reply"] = payload["reply"].strip()
    if isinstance(cube_query, dict):
        intent["cubeQuery"] = cube_query
    if visualization:
        intent["visualization"] = visualization
    if isinstance(payload.get("debug"), dict):
        intent["debug"] = payload["debug"]

    if "reply" not in intent:
        if visualization and isinstance(visualization.get("title"), str) and visualization["title"]:
            intent["reply"] = f"Generated {visualization['title']}."
        elif "cubeQuery" in intent:
            intent["reply"] = "Generated a finance chart."

    return intent if "reply" in intent else None


def _save_chat_history(*, user, session_id: uuid.UUID, prompt: str, reply: str, source: str, cube_query: dict | None, visualization: dict | None) -> None:
    PlotHistory.objects.create(
        user=user,
        session_id=session_id,
        prompt=prompt,
        reply=reply,
        source=source,
        cube_query=cube_query,
        visualization=visualization,
    )


def _n8n_intent(message: str, session_id: uuid.UUID | None = None) -> dict | None:
    webhook = (os.environ.get("N8N_WEBHOOK_URL") or "").strip()
    if not webhook:
        return None
    try:
        logger.info("n8n_intent_request session_id=%s message=%s webhook=%s", session_id, message, webhook)
        response = requests.post(
            webhook,
            json={
                "message": message,
                "sessionId": str(session_id) if session_id else None,
                "systemPrompt": INTENT_PROMPT,
            },
            timeout=15,
        )
        if not response.ok:
            logger.warning(
                "n8n_intent_failed status=%s session_id=%s body=%s",
                response.status_code,
                session_id,
                response.text[:500],
            )
            return None
        data = _normalize_intent_payload(response.json())
        logger.info(
            "n8n_intent_response session_id=%s keys=%s debug=%s",
            session_id,
            sorted(data.keys()) if isinstance(data, dict) else type(data).__name__,
            data.get("debug") if isinstance(data, dict) else None,
        )
        return data
    except Exception:
        logger.exception("n8n_intent_exception session_id=%s", session_id)
        return None


class CubeTokenView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"token": _generate_cube_token()})


class ChatView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=ChatRequestSerializer,
        responses={200: ChatResponseSerializer},
        description="Returns a reply and, when possible, a Cube query plus dynamic visualization config.",
    )
    def post(self, request):
        serializer = ChatRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        message = serializer.validated_data["message"].strip()
        session_id = serializer.validated_data.get("sessionId") or uuid.uuid4()

        heuristic_intent = _heuristic_intent(message)
        n8n_intent = _n8n_intent(message, session_id)

        source = "heuristic"
        intent = heuristic_intent
        if n8n_intent:
            source = "n8n"
            intent = n8n_intent

        reply = intent["reply"]
        payload = {"sessionId": session_id, "reply": reply, "source": source}
        if "cubeQuery" in intent:
            payload["cubeQuery"] = intent["cubeQuery"]
        if "visualization" in intent:
            payload["visualization"] = intent["visualization"]

        _save_chat_history(
            user=request.user,
            session_id=session_id,
            prompt=message,
            reply=reply,
            source=source,
            cube_query=payload.get("cubeQuery"),
            visualization=payload.get("visualization"),
        )

        logger.info(
            "chat_response_source=%s session_id=%s message=%s cube_query=%s visualization=%s",
            source,
            session_id,
            message,
            json.dumps(payload.get("cubeQuery")),
            json.dumps(payload.get("visualization")),
        )
        return Response(ChatResponseSerializer(payload).data)


class PlotHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = list(
            PlotHistory.objects.filter(user=request.user)
            .order_by("-created_at", "-id")
        )

        sessions: dict[str, dict] = {}
        session_order: list[str] = []

        for row in rows:
            key = str(row.session_id)
            if key not in sessions:
                sessions[key] = {
                    "sessionId": row.session_id,
                    "title": row.prompt[:80],
                    "updatedAt": row.created_at,
                    "source": row.source,
                    "cubeQuery": row.cube_query,
                    "visualization": row.visualization,
                    "messages": [],
                }
                session_order.append(key)

            sessions[key]["messages"].append(
                {"role": "user", "content": row.prompt, "createdAt": row.created_at}
            )
            sessions[key]["messages"].append(
                {"role": "assistant", "content": row.reply, "createdAt": row.created_at}
            )

        payload = []
        for key in session_order:
            session = sessions[key]
            session["messages"].sort(key=lambda item: item["createdAt"])
            payload.append(session)

        return Response(ChatHistorySessionSerializer(payload, many=True).data)

    def delete(self, request, session_id: uuid.UUID):
        deleted_count, _ = PlotHistory.objects.filter(
            user=request.user,
            session_id=session_id,
        ).delete()
        if deleted_count == 0:
            return Response(status=404)
        return Response(status=204)
