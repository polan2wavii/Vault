from django.conf import settings
from django.db import models


class VaultProfile(models.Model):
    """
    Per-user encryption parameters. Note what's NOT here: the master
    password itself. `salt` lets the client re-derive the same AES key
    from the password on every unlock; `verifier_*` is a small ciphertext
    blob (a known string encrypted with that key) the client decrypts to
    confirm the password was correct, without the server ever being able
    to check the password itself.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='vault_profile'
    )
    salt = models.CharField(max_length=64)
    verifier_iv = models.CharField(max_length=64)
    verifier_data = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'VaultProfile(user={self.user_id})'


class VaultEntry(models.Model):
    """
    One encrypted credential entry. `data` holds the AES-GCM ciphertext of
    a JSON blob like {"app": "...", "username": "...", "password": "...",
    "notes": "..."} - encrypted entirely client-side. This model, and
    everything that touches it server-side, only ever sees ciphertext.
    """

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='vault_entries'
    )
    iv = models.CharField(max_length=64)
    data = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        return f'VaultEntry(id={self.id}, owner={self.owner_id})'
