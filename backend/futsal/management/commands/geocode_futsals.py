"""
Management command: geocode_futsals

One-shot geocoding of all futsals that have a location but no lat/lng.
Uses Nominatim (free, no API key). Respects 1 req/sec rate limit.

Usage:
    python manage.py geocode_futsals
    python manage.py geocode_futsals --force    # Re-geocode all, even those with lat/lng
"""

from django.core.management.base import BaseCommand

from futsal.models import Futsal
from futsal.utilities.geocoding import geocode_futsal


class Command(BaseCommand):
    help = 'Geocode all futsal venues using Nominatim (OpenStreetMap).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force', action='store_true',
            help='Re-geocode all futsals, even those that already have lat/lng.',
        )

    def handle(self, *args, **options):
        force = options['force']

        if force:
            futsals = Futsal.objects.filter(location__isnull=False).exclude(location='')
        else:
            futsals = Futsal.objects.filter(
                location__isnull=False,
            ).exclude(location='').filter(
                latitude__isnull=True,
            )

        total = futsals.count()
        self.stdout.write(self.style.NOTICE(f'Geocoding {total} futsal(s)...'))

        success = 0
        for futsal in futsals:
            self.stdout.write(f'  [{futsal.name}] "{futsal.location}" ...', ending=' ')
            if geocode_futsal(futsal, force=force):
                self.stdout.write(self.style.SUCCESS(f'({futsal.latitude}, {futsal.longitude})'))
                success += 1
            else:
                self.stdout.write(self.style.WARNING('FAILED'))

        self.stdout.write(self.style.SUCCESS(f'\nDone: {success}/{total} geocoded successfully.'))
