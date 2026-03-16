from rest_framework import serializers

from .models import PlotHistory


class ChatRequestSerializer(serializers.Serializer):
    message = serializers.CharField(max_length=4000)
    sessionId = serializers.UUIDField(required=False)


class ChatResponseSerializer(serializers.Serializer):
    sessionId = serializers.UUIDField()
    reply = serializers.CharField()
    source = serializers.CharField()
    cubeQuery = serializers.JSONField(required=False)
    visualization = serializers.JSONField(required=False)


class ChatHistoryMessageSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=["user", "assistant"])
    content = serializers.CharField()
    createdAt = serializers.DateTimeField()


class ChatHistorySessionSerializer(serializers.Serializer):
    sessionId = serializers.UUIDField()
    title = serializers.CharField()
    updatedAt = serializers.DateTimeField()
    source = serializers.CharField()
    cubeQuery = serializers.JSONField(required=False, allow_null=True)
    visualization = serializers.JSONField(required=False, allow_null=True)
    messages = ChatHistoryMessageSerializer(many=True)
