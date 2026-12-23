from django.db.models import Count, Q
from rest_framework import generics, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import Task
from .serializers import RegisterSerializer, TaskSerializer


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class LoginView(TokenObtainPairView):
    """Gives an access token and a refresh token. Limited, to slow down password guessing."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class TaskViewSet(viewsets.ModelViewSet):
    """List, create, read, update and delete the logged-in user's own tasks."""

    serializer_class = TaskSerializer
    filterset_fields = ["status", "priority"]
    search_fields = ["title", "notes"]
    ordering_fields = ["due_date", "priority", "created_at"]

    def get_queryset(self):
        # Another user's task is not in this list, so asking for it gives 404.
        return Task.objects.filter(owner=self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @action(detail=False)
    def summary(self, request):
        """Counts for the top of the page, in two queries however many tasks there are."""
        tasks = self.get_queryset()
        counts = tasks.aggregate(
            total=Count("id"),
            **{value: Count("id", filter=Q(status=value)) for value in Task.Status.values},
        )
        return Response({**counts, "overdue": tasks.overdue().count()})
