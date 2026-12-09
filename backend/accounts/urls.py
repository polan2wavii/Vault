from django.urls import path
from rest_framework_simplejwt.views import (
    TokenBlacklistView,
    TokenObtainPairView,
    TokenRefreshView,
)

from .views import MeView, RegisterView


class ThrottledTokenObtainPairView(TokenObtainPairView):
    throttle_scope = 'auth'


class ThrottledTokenRefreshView(TokenRefreshView):
    throttle_scope = 'auth'


class ThrottledTokenBlacklistView(TokenBlacklistView):
    throttle_scope = 'auth'


urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    path('token/', ThrottledTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', ThrottledTokenRefreshView.as_view(), name='token_refresh'),
    path('token/blacklist/', ThrottledTokenBlacklistView.as_view(), name='token_blacklist'),
    path('me/', MeView.as_view(), name='me'),
]
