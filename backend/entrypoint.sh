#!/bin/sh

echo "Waiting for postgres..."
while ! nc -z db 5432; do
  sleep 0.1
done
echo "PostgreSQL started"

echo "Applying database migrations..."
python manage.py migrate

echo "Creating demo users..."
python manage.py seed_demo

echo "Seeding finance KPI dataset..."
python manage.py seed_finance

echo "Starting server..."
python manage.py runserver 0.0.0.0:8000
