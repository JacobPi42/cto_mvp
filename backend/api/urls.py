from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import ChatView, CubeTokenView, PlotHistoryView

urlpatterns = [
    path("auth/token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("chat/", ChatView.as_view(), name="chat"),
    path("plot-history/", PlotHistoryView.as_view(), name="plot-history"),
    path("plot-history/<uuid:session_id>/", PlotHistoryView.as_view(), name="plot-history-detail"),
    path("cube-token/", CubeTokenView.as_view(), name="cube-token"),
]
