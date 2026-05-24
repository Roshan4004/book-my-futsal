from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('futsal', '0006_add_rating_cache_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='futsal',
            name='latitude',
            field=models.FloatField(blank=True, help_text='Geocoded latitude from location address (via Nominatim)', null=True),
        ),
        migrations.AddField(
            model_name='futsal',
            name='longitude',
            field=models.FloatField(blank=True, help_text='Geocoded longitude from location address (via Nominatim)', null=True),
        ),
    ]
