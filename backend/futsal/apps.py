from django.apps import AppConfig


class FutsalConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'futsal'
    verbose_name = 'Futsal Management'

    def ready(self):
        import futsal.signals  # noqa: F401
