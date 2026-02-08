<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Illuminate\Support\Facades\Auth;

class CheckRole
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     * @param  string  $role
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        if (!Auth::check()) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $user = Auth::user();

        // Support multiple roles (e.g., role:pharmacist,admin)
        $allowedRoles = [];
        foreach ($roles as $role) {
            // Handle comma-separated roles
            $allowedRoles = array_merge($allowedRoles, explode(',', $role));
        }
        $allowedRoles = array_map('trim', $allowedRoles);

        if (!in_array($user->role, $allowedRoles)) {
            return response()->json([
                'message' => 'Forbidden. Required role: ' . implode(' or ', $allowedRoles)
            ], 403);
        }

        // Check if user is approved (for doctors and pharmacists)
        if (in_array($user->role, ['doctor', 'pharmacist']) && !$user->approved) {
            return response()->json([
                'message' => 'Your account is pending approval. Please wait for admin approval.',
                'pending_approval' => true
            ], 403);
        }

        return $next($request);
    }
}
