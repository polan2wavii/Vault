from django.contrib import admin

from .models import VaultProfile, VaultEntry


@admin.register(VaultProfile)
class VaultProfileAdmin(admin.ModelAdmin):
    list_display = ['user', 'created_at']
    readonly_fields = ['salt', 'verifier_iv', 'verifier_data', 'created_at']


@admin.register(VaultEntry)
class VaultEntryAdmin(admin.ModelAdmin):
    # Only ciphertext is ever visible here - the admin has no way to
    # decrypt an entry without the owner's master password, by design.
    list_display = ['id', 'owner', 'updated_at']
    readonly_fields = ['iv', 'data', 'created_at', 'updated_at']
