from rest_framework import permissions


class IsOwner(permissions.BasePermission):
    """
    Allow access only to users with 'owner' role.
    """
    
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role == 'owner'


class IsCustomer(permissions.BasePermission):
    """
    Allow access only to users with 'user' (customer) role.
    """
    
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated and request.user.role == 'user'


class IsOwnerOrReadOnly(permissions.BasePermission):
    """
    Allow owners to write, customers to read only.
    """
    
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return request.user and request.user.is_authenticated and request.user.role == 'owner'


class IsAuthenticatedUser(permissions.BasePermission):
    """
    Simple authenticated check - any authenticated user.
    """
    
    def has_permission(self, request, view):
        return request.user and request.user.is_authenticated
