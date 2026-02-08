<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Appointment;
use App\Models\Drug;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Carbon\Carbon;

class AdminController extends Controller
{
    /**
     * Get all users (Admin only)
     * GET /api/admin/users
     */
    public function index()
    {
        $users = User::select('id', 'name', 'email', 'role', 'approved', 'original_role', 'created_at')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json($users);
    }

    /**
     * Get all approved doctors (Available for all authenticated users)
     * GET /api/doctors
     */
    public function getDoctors()
    {
        $doctors = User::where('role', 'doctor')
            ->where('approved', true)
            ->select('id', 'name', 'email', 'profile_image', 'created_at')
            ->orderBy('name', 'asc')
            ->get();

        return response()->json($doctors);
    }

    
    public function makeAdmin(User $user)
    {
        try {
            // Prevent making yourself admin (you're already admin)
            if ($user->id === Auth::id()) {
                return response()->json([
                    'message' => 'You are already an admin'
                ], 422);
            }

            // Check if user is already admin
            if ($user->role === 'admin') {
                return response()->json([
                    'message' => 'User is already an admin'
                ], 422);
            }

            // Store original role if not already stored
            if (!$user->original_role) {
                $user->original_role = $user->role;
            }
            
            $user->role = 'admin';
            $user->save();

            return response()->json([
                'message' => 'User has been granted admin access',
                'user' => $user->only(['id', 'name', 'email', 'role', 'original_role', 'approved']),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'An error occurred while granting admin access',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Remove admin role from a user (Admin only)
     * POST /api/admin/users/{user}/remove-admin
     */
    public function removeAdmin(User $user)
    {
        try {
            // Prevent removing admin from yourself
            if ($user->id === Auth::id()) {
                return response()->json([
                    'message' => 'You cannot remove admin role from yourself'
                ], 422);
            }

            // Check if user is not admin
            if ($user->role !== 'admin') {
                return response()->json([
                    'message' => 'User is not an admin'
                ], 422);
            }

            // Restore original role if exists, otherwise set to patient
            $user->role = $user->original_role ?? 'patient';
            $user->save();

            return response()->json([
                'message' => 'Admin role has been removed from user',
                'user' => $user->only(['id', 'name', 'email', 'role', 'original_role', 'approved']),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'An error occurred while removing admin role',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Approve a user (Admin only)
     * POST /api/admin/users/{user}/approve
     */
    public function approve(User $user)
    {
        try {
            if ($user->approved) {
                return response()->json([
                    'message' => 'User is already approved'
                ], 422);
            }

            $user->approved = true;
            $user->save();

            // Notify user about approval
            try {
                \App\Models\Notification::create([
                    'user_id' => $user->id,
                    'title' => 'Account Approved',
                    'message' => "Your account has been approved. You can now access all features.",
                    'type' => 'success',
                ]);
            } catch (\Exception $e) {
                // Log but don't fail
                \Illuminate\Support\Facades\Log::error('Failed to create approval notification: ' . $e->getMessage());
            }

            return response()->json([
                'message' => 'User has been approved successfully',
                'user' => $user->only(['id', 'name', 'email', 'role', 'approved']),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'An error occurred while approving the user',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Reject a user (Admin only)
     * POST /api/admin/users/{user}/reject
     */
    public function reject(User $user)
    {
        try {
            if (!$user->approved && $user->role === 'patient') {
                return response()->json([
                    'message' => 'Cannot reject patient accounts'
                ], 422);
            }

            $user->approved = false;
            $user->save();

            // Notify user about rejection
            try {
                \App\Models\Notification::create([
                    'user_id' => $user->id,
                    'title' => 'Account Rejected',
                    'message' => "Your account approval has been rejected. Please contact admin for more information.",
                    'type' => 'warning',
                ]);
            } catch (\Exception $e) {
                // Log but don't fail
                \Illuminate\Support\Facades\Log::error('Failed to create rejection notification: ' . $e->getMessage());
            }

            return response()->json([
                'message' => 'User has been rejected',
                'user' => $user->only(['id', 'name', 'email', 'role', 'approved']),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'An error occurred while rejecting the user',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get user details (Admin only)
     * GET /api/admin/users/{user}
     */
    public function show(User $user)
    {
        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'approved' => $user->approved,
            'created_at' => $user->created_at,
            'prescriptions_as_patient' => $user->prescriptionsAsPatient()->count(),
            'prescriptions_as_doctor' => $user->prescriptionsAsDoctor()->count(),
            'appointments_as_patient' => $user->appointmentsAsPatient()->count(),
            'appointments_as_doctor' => $user->appointmentsAsDoctor()->count(),
        ]);
    }

    /**
     * Get dashboard statistics
     * GET /api/dashboard/stats
     */
    public function getDashboardStats()
    {
        try {
            $user = Auth::user();
            $stats = [];

            if ($user->role === 'admin') {
                // Admin sees all statistics
                $stats = [
                    'totalPatients' => User::where('role', 'patient')->count(),
                    'totalDoctors' => User::where('role', 'doctor')->where('approved', true)->count(),
                    'totalAppointments' => Appointment::where('status', '!=', 'cancelled')->count(),
                    'todayAppointments' => Appointment::whereDate('datetime', Carbon::today())
                        ->where('status', '!=', 'cancelled')
                        ->count(),
                    'pendingAppointments' => Appointment::whereIn('status', ['pending', 'booked'])->count(),
                    'completedAppointments' => Appointment::where('status', 'completed')->count(),
                ];
            } elseif ($user->role === 'doctor') {
                // Doctor sees their own statistics
                $stats = [
                    'totalPatients' => Appointment::where('doctor_id', $user->id)
                        ->distinct('patient_id')
                        ->count('patient_id'),
                    'totalDoctors' => 1, // Themselves
                    'totalAppointments' => Appointment::where('doctor_id', $user->id)
                        ->where('status', '!=', 'cancelled')
                        ->count(),
                    'todayAppointments' => Appointment::where('doctor_id', $user->id)
                        ->whereDate('datetime', Carbon::today())
                        ->where('status', '!=', 'cancelled')
                        ->count(),
                    'pendingAppointments' => Appointment::where('doctor_id', $user->id)
                        ->whereIn('status', ['pending', 'booked'])
                        ->count(),
                    'completedAppointments' => Appointment::where('doctor_id', $user->id)
                        ->where('status', 'completed')
                        ->count(),
                ];
            } elseif ($user->role === 'patient') {
                // Patient sees their own statistics
                $stats = [
                    'totalPatients' => 1, // Themselves
                    'totalDoctors' => Appointment::where('patient_id', $user->id)
                        ->distinct('doctor_id')
                        ->count('doctor_id'),
                    'totalAppointments' => Appointment::where('patient_id', $user->id)
                        ->where('status', '!=', 'cancelled')
                        ->count(),
                    'todayAppointments' => Appointment::where('patient_id', $user->id)
                        ->whereDate('datetime', Carbon::today())
                        ->where('status', '!=', 'cancelled')
                        ->count(),
                    'pendingAppointments' => Appointment::where('patient_id', $user->id)
                        ->whereIn('status', ['pending', 'booked'])
                        ->count(),
                    'completedAppointments' => Appointment::where('patient_id', $user->id)
                        ->where('status', 'completed')
                        ->count(),
                ];
            }

            return response()->json($stats);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'An error occurred while fetching statistics',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get reports statistics for charts
     * GET /api/reports/stats
     */
    public function getReportsStats()
    {
        try {
            $user = Auth::user();
            
            if ($user->role !== 'admin') {
                return response()->json([
                    'message' => 'Only admins can view reports'
                ], 403);
            }

            // Get drug statistics
            $totalDrugs = Drug::count();
            $availableDrugs = Drug::where('stock', '>', 0)->count();
            $outOfStockDrugs = Drug::where('stock', '=', 0)->count();
            $lowStockDrugs = Drug::where('stock', '>', 0)
                ->where('stock', '<=', 10)
                ->count();

            // Get user statistics
            $totalPatients = User::where('role', 'patient')->count();
            $totalDoctors = User::where('role', 'doctor')->where('approved', true)->count();
            $totalPharmacists = User::where('role', 'pharmacist')->where('approved', true)->count();

            // Get appointment statistics
            $totalAppointments = Appointment::where('status', '!=', 'cancelled')->count();
            $completedAppointments = Appointment::where('status', 'completed')->count();
            $pendingAppointments = Appointment::whereIn('status', ['pending', 'booked'])->count();

            return response()->json([
                'drugs' => [
                    'total' => $totalDrugs,
                    'available' => $availableDrugs,
                    'outOfStock' => $outOfStockDrugs,
                    'lowStock' => $lowStockDrugs,
                ],
                'users' => [
                    'totalPatients' => $totalPatients,
                    'totalDoctors' => $totalDoctors,
                    'totalPharmacists' => $totalPharmacists,
                ],
                'appointments' => [
                    'total' => $totalAppointments,
                    'completed' => $completedAppointments,
                    'pending' => $pendingAppointments,
                ],
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'An error occurred while fetching reports statistics',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }
}
