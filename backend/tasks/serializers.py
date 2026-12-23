from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Task

User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = ["id", "username", "password"]

    def validate(self, data):
        try:
            validate_password(data["password"], user=User(username=data["username"]))
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": error.messages})
        return data

    def create(self, data):
        # create_user hashes the password. create would save it as plain text.
        return User.objects.create_user(**data)


class TaskSerializer(serializers.ModelSerializer):
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = Task
        # owner is left out on purpose: it comes from the login, never from the request.
        fields = [
            "id", "title", "notes", "status", "priority", "priority_label", "due_date",
            "is_overdue", "created_at", "updated_at", "completed_at",
        ]
        read_only_fields = ["created_at", "updated_at", "completed_at"]
