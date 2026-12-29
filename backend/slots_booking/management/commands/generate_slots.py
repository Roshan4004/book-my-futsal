"""
Management command: generate_slots

Runs the daily slot generation cron job.
Generates slots for day+7, cleans up past non-booked slots.

Usage:
    python manage.py generate_slots

On EC2 (crontab):
    0 0 * * * cd /path/to/backend && /path/to/venv/bin/python manage.py generate_slots >> /var/log/slots.log 2>&1
"""

from django.core.management.base import BaseCommand

from slots_booking.utilities.background import wait_for_background_threads
from slots_booking.utilities.slot_generator import daily_slot_cron


class Command(BaseCommand):
    help = 'Generate booking slots for the next day in the rolling 7-day window and clean up past slots.'
    
    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE('Starting daily slot generation...'))
        
        total_created = daily_slot_cron()
        if not wait_for_background_threads():
            self.stderr.write('Some emails or notifications did not finish in time.')
        
        self.stdout.write(self.style.SUCCESS(f'Done — {total_created} slots generated.'))
