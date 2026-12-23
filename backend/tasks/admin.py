from django.contrib import admin

from .models import Task


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ["title", "owner", "status", "priority", "due_date"]
    list_filter = ["status", "priority"]
    search_fields = ["title", "notes", "owner__username"]
    list_select_related = ["owner"]
    readonly_fields = ["created_at", "updated_at", "completed_at"]
