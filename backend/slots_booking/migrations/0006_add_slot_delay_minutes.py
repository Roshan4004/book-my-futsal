from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('slots_booking', '0005_add_completed_slot_state'),
    ]

    operations = [
        migrations.AddField(
            model_name='slotinstance',
            name='delay_minutes',
            field=models.PositiveSmallIntegerField(default=0, help_text='Minutes this slot was delayed from its original generated time. 0 means not delayed.'),
        ),
    ]