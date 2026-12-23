from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Task

User = get_user_model()
PASSWORD = "blue-river-42"


class LoginTests(APITestCase):
    def setUp(self):
        cache.clear()  # the login limit is counted in the cache

    def register(self, **data):
        return self.client.post(reverse("register"), {"username": "asha", "password": PASSWORD, **data})

    def test_register_login_and_use_the_api(self):
        response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertNotIn("password", response.data)

        tokens = self.client.post(reverse("login"), {"username": "asha", "password": PASSWORD}).data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(self.client.get(reverse("task-list")).status_code, 200)

    def test_refresh_gives_a_new_access_token(self):
        self.register()
        tokens = self.client.post(reverse("login"), {"username": "asha", "password": PASSWORD}).data
        response = self.client.post(reverse("token-refresh"), {"refresh": tokens["refresh"]})
        self.assertIn("access", response.data)

    def test_password_is_stored_hashed(self):
        self.register()
        user = User.objects.get(username="asha")
        self.assertNotEqual(user.password, PASSWORD)
        self.assertTrue(user.check_password(PASSWORD))

    def test_weak_password_is_refused(self):
        response = self.register(password="12345")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)

    def test_same_username_twice_is_refused(self):
        self.register()
        self.assertEqual(self.register().status_code, 400)

    def test_wrong_password_is_refused(self):
        self.register()
        response = self.client.post(reverse("login"), {"username": "asha", "password": "wrong"})
        self.assertEqual(response.status_code, 401)

    def test_too_many_login_tries_are_stopped(self):
        for _ in range(10):
            self.client.post(reverse("login"), {"username": "asha", "password": "wrong"})
        response = self.client.post(reverse("login"), {"username": "asha", "password": "wrong"})
        self.assertEqual(response.status_code, 429)


class TaskTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.asha = User.objects.create_user("asha", password=PASSWORD)
        cls.ravi = User.objects.create_user("ravi", password=PASSWORD)
        cls.today = timezone.localdate()

    def setUp(self):
        self.client.force_authenticate(self.asha)

    def add(self, owner=None, **data):
        return Task.objects.create(owner=owner or self.asha, **{"title": "Pay rent", **data})

    def url(self, task):
        return reverse("task-detail", args=[task.pk])

    def test_login_is_needed(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(reverse("task-list")).status_code, 401)

    def test_create_read_update_delete(self):
        created = self.client.post(reverse("task-list"), {"title": "Learn Django", "priority": 3})
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["priority_label"], "High")
        url = reverse("task-detail", args=[created.data["id"]])

        self.assertEqual(self.client.patch(url, {"title": "Learn DRF"}).data["title"], "Learn DRF")
        self.assertEqual(self.client.get(url).data["title"], "Learn DRF")
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(Task.objects.exists())

    def test_the_owner_comes_from_the_login(self):
        self.client.post(reverse("task-list"), {"title": "Mine", "owner": self.ravi.pk})
        self.assertEqual(Task.objects.get().owner, self.asha)

    def test_nobody_can_reach_another_users_task(self):
        other = self.add(owner=self.ravi)
        self.assertEqual(self.client.get(reverse("task-list")).data["count"], 0)
        self.assertEqual(self.client.get(self.url(other)).status_code, 404)
        self.assertEqual(self.client.patch(self.url(other), {"title": "Hacked"}).status_code, 404)
        self.assertEqual(self.client.delete(self.url(other)).status_code, 404)
        other.refresh_from_db()
        self.assertEqual(other.title, "Pay rent")

    def test_bad_values_are_refused(self):
        for bad in ({"title": "   "}, {"title": "x" * 121}, {"title": "A", "status": "later"}, {"title": "A", "priority": 9}):
            with self.subTest(bad=bad):
                self.assertEqual(self.client.post(reverse("task-list"), bad).status_code, 400)

    def test_database_refuses_an_empty_title(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.add(title="")

    def test_completed_at_follows_the_status(self):
        task = self.add()
        self.assertIsNotNone(self.client.patch(self.url(task), {"status": "done"}).data["completed_at"])
        self.assertIsNone(self.client.patch(self.url(task), {"status": "doing"}).data["completed_at"])

    def test_only_unfinished_past_tasks_are_overdue(self):
        yesterday = self.today - timedelta(days=1)
        late = self.add(due_date=yesterday)
        self.add(due_date=yesterday, status="done")
        self.add(due_date=self.today)
        self.add()
        self.assertEqual(list(Task.objects.overdue()), [late])
        self.assertEqual([task.pk for task in Task.objects.all() if task.is_overdue], [late.pk])

    def test_filter_search_and_order(self):
        self.add(title="Buy milk", due_date=self.today)
        self.add(title="Call bank", status="done", due_date=self.today - timedelta(days=3))

        def titles(**query):
            return [task["title"] for task in self.client.get(reverse("task-list"), query).data["results"]]

        self.assertEqual(titles(status="done"), ["Call bank"])
        self.assertEqual(titles(search="milk"), ["Buy milk"])
        self.assertEqual(titles(ordering="due_date"), ["Call bank", "Buy milk"])

    def test_summary_counts_only_my_tasks_in_two_queries(self):
        self.add(due_date=self.today - timedelta(days=1))
        self.add(status="doing")
        self.add(status="done")
        self.add(owner=self.ravi)
        with self.assertNumQueries(2):
            data = self.client.get(reverse("task-summary")).data
        self.assertEqual(data, {"total": 3, "todo": 1, "doing": 1, "done": 1, "overdue": 1})

    def test_list_does_not_run_a_query_per_task(self):
        for number in range(15):
            self.add(title=f"Task {number}")
        with self.assertNumQueries(2):  # one to count, one to read the page
            self.client.get(reverse("task-list"))
