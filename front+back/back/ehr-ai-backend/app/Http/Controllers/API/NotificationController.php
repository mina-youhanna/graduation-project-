<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Notification;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;

class NotificationController extends Controller
{
    public function getNotifications(Request $request)
    {
        // Use Auth::user() instead of $request->user() for better compatibility
        $user = Auth::user();

        if (!$user) {
            return response()->json([
                'notifications' => [],
                'unread_count' => 0,
            ], 401);
        }

        // Get all notifications (read and unread) ordered by created_at desc
        $notifications = Notification::where('user_id', $user->id)
            ->orderBy('created_at', 'desc')
            ->limit(50) // Limit to 50 most recent notifications
            ->get()
            ->map(function ($notification) {
                return [
                    'id' => $notification->id,
                    'title' => $notification->title,
                    'message' => $notification->message,
                    'type' => $notification->type,
                    'icon' => $this->getNotificationIcon($notification->type),
                    'read_at' => $notification->read_at,
                    'read' => $notification->read_at !== null,
                    'created_at' => $notification->created_at->toIso8601String(),
                    'route' => $this->getNotificationRoute($notification->type, $notification->id),
                ];
            });

        // Get unread count
        $unreadCount = Notification::where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'notifications' => $notifications,
            'unread_count' => $unreadCount,
        ]);
    }

    public function markAsRead($id)
    {
        $user = Auth::user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated'
            ], 401);
        }

        $notification = Notification::where('id', $id)
            ->where('user_id', $user->id)
            ->first();

        if (!$notification) {
            return response()->json([
                'message' => 'Notification not found'
            ], 404);
        }

        if ($notification->read_at === null) {
            $notification->read_at = now();
            $notification->save();
        }

        return response()->json([
            'message' => 'Notification marked as read',
            'notification' => [
                'id' => $notification->id,
                'read_at' => $notification->read_at,
            ]
        ]);
    }

    public function markAllAsRead()
    {
        $user = Auth::user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated'
            ], 401);
        }

        Notification::where('user_id', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'message' => 'All notifications marked as read'
        ]);
    }

    private function getNotificationRoute($type, $notificationId)
    {
        // Map notification types to routes
        $routes = [
            'appointment' => '/appointments',
            'attendance' => '/appointments',
            'prescription' => '/prescriptions',
            'drug' => '/drugs',
            'serving' => '/drug-reservations',
            'pharmacy' => '/drug-reservations',
            'announcement' => '/notifications',
            'info' => '/notifications',
            'warning' => '/notifications',
            'success' => '/notifications',
        ];

        return $routes[$type] ?? '/notifications';
    }

    private function getNotificationIcon($type)
    {
        $icons = [
            // Appointments (المواعيد)
            'attendance' => 'fa-calendar-check',
            'appointment' => 'fa-calendar-alt',
            
            // Drugs & Prescriptions (الأدوية والوصفات)
            'serving' => 'fa-pills',
            'drug' => 'fa-capsules',
            'prescription' => 'fa-file-medical',
            'pharmacy' => 'fa-prescription-bottle',
            
            // General (عام)
            'announcement' => 'fa-bullhorn',
            'info' => 'fa-info-circle',
            'warning' => 'fa-exclamation-triangle',
            'success' => 'fa-check-circle',
            
            // Default
            'default' => 'fa-bell'
        ];

        return $icons[$type] ?? $icons['default'];
    }
}

