import uuid
from django.db import models
from django.conf import settings
from django.core.validators import MinValueValidator


class OwnerApplication(models.Model):
    """
    Tracks a user's request to become a futsal owner.
    
    Flow: user submits application → admin reviews → approve/reject.
    On approval: user.role → 'owner', a Futsal record is created in draft state.
    OneToOne with User ensures one application per user.
    """
    
    STATUS_CHOICES = [
        ('pending', 'Pending Review'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
        ('locked', 'Locked'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='owner_application',
        help_text="The user who applied to become an owner"
    )
    futsal_name = models.CharField(max_length=100, help_text="Proposed name for the futsal venue")
    phone_number = models.CharField(max_length=15, help_text="Contact phone for the application")
    address = models.CharField(max_length=255, help_text="Address of the proposed futsal venue")
    contact_email = models.EmailField(help_text="Contact email for the application. Used for approval notification and as futsal contact email.")
    message = models.TextField(blank=True, help_text="Optional message or additional info from applicant")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    admin_notes = models.TextField(blank=True, help_text="Internal notes from admin during review")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='reviewed_applications',
        help_text="Admin (superuser) who reviewed this application"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'owner_applications'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status']),
            models.Index(fields=['user']),
        ]
    
    def __str__(self):
        return f"{self.user.email} - {self.futsal_name} ({self.get_status_display()})"


class Futsal(models.Model):
    """
    Futsal venue profile. Created in 'draft' state after admin approves an OwnerApplication.
    Owner completes onboarding (fills details, images, schedule) then it becomes 'active'.
    
    OneToOne with User: one futsal per owner (MVP constraint).
    
    Images use Appwrite file IDs instead of full URLs — URLs are constructed 
    deterministically using build_appwrite_url() utility, no API call needed.
    """
    
    PUBLISH_STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('active', 'Active'),
        ('inactive', 'Inactive'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='futsal',
        help_text="Owner of this futsal venue"
    )
    name = models.CharField(max_length=100, help_text="Name of the futsal venue")
    description = models.TextField(blank=True, help_text="Description/bio of the futsal")
    location = models.CharField(max_length=255, blank=True, help_text="Full address/location")
    contact_phone = models.CharField(max_length=15, blank=True, help_text="Public contact phone")
    contact_email = models.EmailField(blank=True, help_text="Public contact email")
    main_image_file_id = models.CharField(
        max_length=100, blank=True,
        help_text="Appwrite file ID of the main/logo image. URL built via build_appwrite_url()."
    )
    qr_code_file_id = models.CharField(
        max_length=100, blank=True,
        help_text="Appwrite file ID of QR code image for payments."
    )
    min_booking_payment = models.DecimalField(
        max_digits=10, decimal_places=2, default=0,
        validators=[MinValueValidator(0)],
        help_text="Minimum payment amount required when booking (0 = no minimum)"
    )
    price_per_hour = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0)],
        help_text="Default price per 1-hour slot. Can be overridden per day in WeeklySchedule."
    )
    publish_status = models.CharField(
        max_length=20, choices=PUBLISH_STATUS_CHOICES, default='draft',
        help_text="draft = just created, active = publicly visible, inactive = owner deactivated"
    )
    is_onboarding_complete = models.BooleanField(
        default=False,
        help_text="True when owner has filled all required fields and completed onboarding"
    )
    avg_rating = models.DecimalField(
        max_digits=3, decimal_places=2, default=0,
        help_text="Cached average rating from reviews. Lazy-updated on review create/update."
    )
    total_reviews = models.PositiveIntegerField(
        default=0,
        help_text="Cached total review count. Lazy-updated on review create/update."
    )
    latitude = models.FloatField(
        null=True, blank=True,
        help_text="Geocoded latitude from location address (via Nominatim)"
    )
    longitude = models.FloatField(
        null=True, blank=True,
        help_text="Geocoded longitude from location address (via Nominatim)"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'futsals'
        indexes = [
            models.Index(fields=['publish_status']),
            models.Index(fields=['owner']),
        ]
    
    def __str__(self):
        return f"{self.name} ({self.get_publish_status_display()})"


class FutsalImage(models.Model):
    """
    Gallery images for a futsal venue. 
    Stores Appwrite file IDs — URLs are built deterministically via build_appwrite_url().
    display_order controls the order in which images are shown.
    
    Note: The main/cover image is stored as main_image_file_id on the Futsal model.
    This table is only for additional gallery images.
    Frontend uploads to Appwrite directly, then sends file_id here.
    """
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    futsal = models.ForeignKey(Futsal, on_delete=models.CASCADE, related_name='images')
    appwrite_file_id = models.CharField(max_length=100, help_text="Appwrite storage file ID")
    display_order = models.PositiveIntegerField(default=0, help_text="Order in gallery (lower = first)")
    uploaded_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'futsal_images'
        ordering = ['display_order']
    
    def __str__(self):
        return f"{self.futsal.name} - Image #{self.display_order}"


class WeeklySchedule(models.Model):
    """
    Opening hours and pricing per day of the week for a futsal venue.
    Each futsal should have 7 entries (one per day).
    unique_together on (futsal, day_of_week) prevents duplicates.
    
    price_per_hour overrides the Futsal's default price for this specific day.
    If null, the Futsal's default price_per_hour is used.
    This enables dynamic pricing (e.g., higher rates on Saturdays).
    """
    
    DAY_CHOICES = [
        (0, 'Sunday'),
        (1, 'Monday'),
        (2, 'Tuesday'),
        (3, 'Wednesday'),
        (4, 'Thursday'),
        (5, 'Friday'),
        (6, 'Saturday'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    futsal = models.ForeignKey(Futsal, on_delete=models.CASCADE, related_name='weekly_schedules')
    day_of_week = models.IntegerField(choices=DAY_CHOICES, help_text="0=Sunday, 1=Monday, ..., 6=Saturday")
    is_active = models.BooleanField(default=True, help_text="Whether the futsal is open on this day")
    opening_time = models.TimeField(help_text="Opening time for this day")
    closing_time = models.TimeField(help_text="Closing time for this day")
    price_per_hour = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0)],
        help_text="Price override for this day. If null, uses Futsal's default price_per_hour."
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'weekly_schedules'
        unique_together = ('futsal', 'day_of_week')
        ordering = ['day_of_week']
    
    def get_effective_price(self):
        """Return this day's price, falling back to the futsal's default."""
        if self.price_per_hour is not None:
            return self.price_per_hour
        return self.futsal.price_per_hour
    
    def __str__(self):
        price_info = f" (Rs.{self.price_per_hour})" if self.price_per_hour is not None else ""
        return f"{self.futsal.name} - {self.get_day_of_week_display()}{price_info}"
