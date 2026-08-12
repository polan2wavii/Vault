from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import VaultEntry, VaultProfile
from .serializers import VaultEntrySerializer, VaultProfileSerializer


class VaultProfileView(APIView):
    """
    GET  -> this user's salt + verifier, or 404 if the vault hasn't been
            set up yet (the frontend uses that 404 to decide whether to
            show the "create your vault" or "unlock" screen).
    POST -> one-time creation of the salt + verifier. Rejected if a
            profile already exists - changing the master password is a
            deliberate re-encrypt-everything flow, not a plain overwrite,
            so it isn't exposed here.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        try:
            profile = request.user.vault_profile
        except VaultProfile.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(VaultProfileSerializer(profile).data)

    def post(self, request):
        if VaultProfile.objects.filter(user=request.user).exists():
            return Response(
                {'detail': 'Vault already set up for this account.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = VaultProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class VaultEntryViewSet(viewsets.ModelViewSet):
    """
    Standard CRUD over VaultEntry, scoped to request.user so one account
    can never see, list, or touch another account's rows regardless of id.
    """

    serializer_class = VaultEntrySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return VaultEntry.objects.filter(owner=self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)
