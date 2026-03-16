from django.conf import settings
from django.db import models


class PlotHistory(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="plot_history")
    session_id = models.UUIDField(db_index=True)
    prompt = models.TextField()
    reply = models.TextField()
    source = models.CharField(max_length=32)
    cube_query = models.JSONField(null=True, blank=True)
    visualization = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.user_id}:{self.source}:{self.created_at.isoformat()}"
