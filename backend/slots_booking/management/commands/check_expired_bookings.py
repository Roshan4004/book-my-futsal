from django.core.management.base import BaseCommand
from slots_booking.utilities.background import wait_for_background_threads
from slots_booking.utilities.booking_helpers import check_all_expired_bookings


class Command(BaseCommand):
    help = 'Check for expired payment requests and cancel them.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE('Checking for expired payment requests...'))
        
        count = check_all_expired_bookings()
        if not wait_for_background_threads():
            self.stderr.write('Some emails or notifications did not finish in time.')
        
        if count > 0:
            self.stdout.write(self.style.SUCCESS(f'Successfully expired {count} bookings.'))
        else:
            self.stdout.write(self.style.SUCCESS('No expired bookings found.'))
