# Generated migration for adding delay_minutes to Booking model

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('slots_booking', '0006_add_slot_delay_minutes'),
    ]

    operations = [
        migrations.AddField(
            model_name='booking',
            name='delay_minutes',
            field=models.PositiveSmallIntegerField(
                blank=True, 
                default=None, 
                help_text='Total delay affecting this booking (minutes). Set when delay notification is sent.', 
                null=True
            ),
        ),
    ]
