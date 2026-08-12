from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import VaultProfileView, VaultEntryViewSet

router = DefaultRouter()
router.register('entries', VaultEntryViewSet, basename='vault-entry')

urlpatterns = [
    path('profile/', VaultProfileView.as_view(), name='vault-profile'),
    path('', include(router.urls)),
]
