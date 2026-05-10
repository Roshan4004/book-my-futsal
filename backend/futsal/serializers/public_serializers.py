"""
Public-facing serializers for futsal listing.
Used by the customer homepage and search endpoints.
"""

from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from futsal.models import Futsal


class FutsalCardSerializer(serializers.ModelSerializer):
    """Compact futsal card for homepage listing and search results."""
    main_image_url = serializers.SerializerMethodField(
        help_text="Full Appwrite view URL for the main image"
    )

    class Meta:
        model = Futsal
        fields = [
            'id', 'name', 'location', 'description',
            'main_image_url', 'price_per_hour',
            'avg_rating', 'total_reviews',
        ]
        read_only_fields = fields

    @extend_schema_field(OpenApiTypes.URI)
    def get_main_image_url(self, obj) -> str:
        from futsal.utilities.appwrite_futsal_helpers import build_appwrite_url
        return build_appwrite_url(obj.main_image_file_id)


class HomepageResponseSerializer(serializers.Serializer):
    """Response schema for the homepage endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()

    class _DataSerializer(serializers.Serializer):
        hottest = FutsalCardSerializer(many=True)
        featured = FutsalCardSerializer(many=True)

    data = _DataSerializer()


class SearchResponseSerializer(serializers.Serializer):
    """Response schema for the search endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()

    class _DataSerializer(serializers.Serializer):
        results = FutsalCardSerializer(many=True)
        total = serializers.IntegerField()

    data = _DataSerializer()
