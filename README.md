# Task Manager

[![tests](https://github.com/hemanthkumar1012/django-task-manager/actions/workflows/tests.yml/badge.svg)](https://github.com/hemanthkumar1012/django-task-manager/actions/workflows/tests.yml)

A small task app with a **Django REST Framework** API and a **React** page. Each user logs in and sees only their own tasks.

![The task list](docs/screenshot.png)

## What it does

- Create an account and log in (JWT tokens)
- Add, edit, finish and delete tasks, with a priority and a due date
- Filter by status, search, and see which tasks are past their due date
- Manage users and tasks in the Django admin

## Run it

You need Python 3.10 or newer, and Node 22 or newer.

**1. Django API**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Mac or Linux: source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser  # only for the admin page
python manage.py runserver
```

**2. React page**, in a second terminal

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The admin is at http://localhost:8000/admin.

## API

| Method | Address | What it does |
|---|---|---|
| POST | `/api/register/` | create an account |
| POST | `/api/login/` | get an access token and a refresh token |
| POST | `/api/token/refresh/` | get a new access token |
| GET, POST | `/api/tasks/` | list tasks, add a task |
| GET, PUT, PATCH, DELETE | `/api/tasks/<id>/` | one task |
| GET | `/api/tasks/summary/` | counts by status, and overdue |

The list accepts `?status=todo`, `?priority=3`, `?search=milk`, `?ordering=due_date` and `?page=2`.

## How it is built

- **Users cannot reach each other's tasks.** `get_queryset` starts from the logged-in user's tasks, so another user's task gives 404, not 403. That way nobody learns that it exists.
- **The owner comes from the login**, never from the request.
- **`completed_at` is set in the model's `save`**, so it is also right when a task is changed in the admin. `QuerySet.update()` skips `save`, so bulk changes must not use it for the status.
- **The summary takes two queries**, however many tasks there are.
- **Login and register are limited** to 10 tries a minute, to slow down password guessing.

## Tests

```bash
cd backend
python manage.py test
```

18 tests cover login, permissions, wrong input, overdue tasks, filters and the number of database queries. GitHub runs them on SQLite and PostgreSQL.

## Settings

All are optional on your own machine.

| Name | Use |
|---|---|
| `SECRET_KEY` | needed when `DEBUG` is `false` |
| `DEBUG` | `true` by default. Set `false` on a server |
| `DATABASE_URL` | PostgreSQL address. SQLite is used without it |
| `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` | your server and page addresses, separated by commas |
| `VITE_API_URL` | API address for the React build, if it is on another server |

## Limits

- The tokens are kept in the browser's local storage, which is simple, but a script injected into the page could read them. Cookies that scripts cannot read would be safer.
- The login limit is counted in each server process. With more than one process it needs a shared cache such as Redis.
- It is not hosted yet, so there is no live link.
