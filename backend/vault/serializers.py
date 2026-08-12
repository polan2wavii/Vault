from rest_framework import serializers

from .models import VaultProfile, VaultEntry


class VaultProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = VaultProfile
        fields = ['salt', 'verifier_iv', 'verifier_data', 'created_at']
        read_only_fields = ['created_at']


class VaultEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = VaultEntry
        fields = ['id', 'iv', 'data', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']
