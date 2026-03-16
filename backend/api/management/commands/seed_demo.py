import os

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Creates a small set of demo users (admin + demo)."

    def handle(self, *args, **options):
        self.stdout.write(self.style.WARNING("Seeding demo users..."))

        admin_username = (os.environ.get("ADMIN_USERNAME") or "admin").strip()
        admin_email = (os.environ.get("ADMIN_EMAIL") or "admin@example.com").strip()
        admin_password = os.environ.get("ADMIN_PASSWORD") or "1234"

        admin, created = User.objects.get_or_create(
            username=admin_username,
            defaults={"email": admin_email},
        )
        if created:
            self.stdout.write(self.style.SUCCESS(f"Created user: {admin_username}"))
        else:
            self.stdout.write(f"User {admin_username} already exists.")

        if admin.email != admin_email:
            admin.email = admin_email
        if not admin.is_staff or not admin.is_superuser:
            admin.is_staff = True
            admin.is_superuser = True
        if not admin.is_active:
            admin.is_active = True
        admin.set_password(admin_password)
        admin.save()
        self.stdout.write(self.style.SUCCESS(f"Ensured superuser: {admin_username}"))

        demo_username = (os.environ.get("DEMO_USERNAME") or "demo").strip()
        demo_email = (os.environ.get("DEMO_EMAIL") or "demo@example.com").strip()
        demo_password = os.environ.get("DEMO_PASSWORD") or "1234"

        demo, created = User.objects.get_or_create(username=demo_username, defaults={"email": demo_email})
        if created:
            self.stdout.write(self.style.SUCCESS(f"Created user: {demo_username}"))
        else:
            self.stdout.write(f"User {demo_username} already exists.")

        if demo.email != demo_email:
            demo.email = demo_email
        if demo.is_staff or demo.is_superuser:
            demo.is_staff = False
            demo.is_superuser = False
        if not demo.is_active:
            demo.is_active = True
        demo.set_password(demo_password)
        demo.save()
        self.stdout.write(self.style.SUCCESS(f"Ensured demo user: {demo_username}"))
