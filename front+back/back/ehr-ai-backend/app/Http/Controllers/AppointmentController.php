<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\User;
use App\Models\Notification;
use App\Models\DoctorSchedule;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Carbon\Carbon;

class AppointmentController extends Controller
{
    
    public function store(Request $request)
    {
        try {
            // Only patients can book appointments
            if (Auth::user()->role !== 'patient') {
                return response()->json(['message' => 'Only patients can book appointments'], 403);
            }

            $validated = $request->validate([
                'doctor_id' => 'required|exists:users,id',
                'datetime' => 'nullable|date|after:now', // Optional - will auto-find if not provided
                'preferred_date' => 'nullable|date|after_or_equal:today', // Preferred date (optional)
            ]);

            // Verify doctor exists and is actually a doctor
            $doctor = User::find($request->doctor_id);
            if (!$doctor) {
                return response()->json(['message' => 'Doctor not found'], 404);
            }
            
            if ($doctor->role !== 'doctor') {
                return response()->json(['message' => 'Invalid doctor. User must have doctor role'], 422);
            }

            $datetime = null;
            $autoScheduled = false;

            // If datetime is provided, use it
            if ($request->filled('datetime')) {
                try {
                    $datetime = Carbon::parse($request->datetime);
                    
                    // Validate that datetime is in the future
                    if ($datetime->isPast()) {
                        return response()->json([
                            'message' => 'Invalid datetime',
                            'error' => 'Datetime must be in the future'
                        ], 422);
                    }
                } catch (\Exception $e) {
                    return response()->json([
                        'message' => 'Invalid datetime format',
                        'error' => 'Please use format: Y-m-d H:i:s'
                    ], 422);
                }

                // Check if slot is available
                $date = $datetime->format('Y-m-d');
                $schedule = DoctorSchedule::where('doctor_id', $doctor->id)
                    ->where('date', $date)
                    ->first();

                if (!$schedule || !$schedule->is_available) {
                    // Schedule not available for this date, find next available
                    $datetime = $this->findNextAvailableSlot($doctor->id, $datetime->format('Y-m-d'));
                    $autoScheduled = true;
                } else {
                    // Check if there are available slots
                    $bookedCount = Appointment::where('doctor_id', $doctor->id)
                        ->whereDate('datetime', $date)
                        ->where('status', '!=', 'cancelled')
                        ->count();

                    if ($bookedCount >= $schedule->max_appointments) {
                        // Day is full, find next available
                        $datetime = $this->findNextAvailableSlot($doctor->id, $date);
                        $autoScheduled = true;
                    }
                }
            } else {
                // No datetime provided, find next available slot
                $startDate = $request->filled('preferred_date') 
                    ? Carbon::parse($request->preferred_date)->format('Y-m-d')
                    : Carbon::today()->format('Y-m-d');
                
                $datetime = $this->findNextAvailableSlot($doctor->id, $startDate);
                $autoScheduled = true;
            }

            if (!$datetime) {
                return response()->json([
                    'message' => 'No available appointments found. Please contact the doctor or admin.',
                ], 404);
            }

            // Create appointment
            $appointment = Appointment::create([
                'doctor_id' => $request->doctor_id,
                'patient_id' => Auth::id(),
                'datetime' => $datetime,
                'status' => 'booked',
            ]);

            $appointment->load(['doctor', 'patient']);

            // Create notification for patient
            try {
                Notification::create([
                    'user_id' => Auth::id(),
                    'title' => 'Appointment Booked Successfully',
                    'message' => "Your appointment with Dr. {$doctor->name} has been booked for {$appointment->datetime->format('Y-m-d H:i')}. Please arrive on time.",
                    'type' => 'appointment',
                ]);

                // Create notification for doctor
                Notification::create([
                    'user_id' => $doctor->id,
                    'title' => 'New Appointment',
                    'message' => "You have a new appointment with patient {$appointment->patient->name} on {$appointment->datetime->format('Y-m-d H:i')}.",
                    'type' => 'appointment',
                ]);
            } catch (\Exception $e) {
                // Log error but don't fail the appointment creation
                Log::error('Failed to create notifications: ' . $e->getMessage());
            }

            $response = [
                'message' => 'Appointment booked successfully',
                'appointment' => $appointment,
            ];

            if ($autoScheduled) {
                $response['auto_scheduled'] = true;
                $response['message'] = 'Appointment booked successfully. The system automatically found the next available slot.';
            }

            return response()->json($response, 201);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'An error occurred while booking the appointment',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get patient's appointments
     * GET /api/appointments/my
     */
    public function myAppointments()
    {
        $appointments = Appointment::where('patient_id', Auth::id())
            ->with(['doctor'])
            ->orderBy('datetime', 'desc')
            ->get();

        return response()->json($appointments);
    }

    /**
     * Get doctor's appointments (Doctor only)
     * GET /api/appointments/doctor
     */
    public function doctorAppointments()
    {
        // Only doctors can view their appointments
        if (Auth::user()->role !== 'doctor') {
            return response()->json(['message' => 'Only doctors can view doctor appointments'], 403);
        }

        // Auto-complete appointments that have passed their duration
        $this->autoCompleteExpiredAppointments();

        $appointments = Appointment::where('doctor_id', Auth::id())
            ->with(['patient'])
            ->orderBy('datetime', 'desc')
            ->get();

        return response()->json($appointments);
    }

    /**
     * Auto-complete appointments that have passed their duration (30 minutes by default)
     */
    private function autoCompleteExpiredAppointments()
    {
        $now = Carbon::now();
        
        // Get all active appointments (booked or confirmed) that haven't been completed or cancelled
        $activeAppointments = Appointment::whereIn('status', ['booked', 'confirmed', 'rescheduled'])
            ->where('datetime', '<=', $now)
            ->get();

        foreach ($activeAppointments as $appointment) {
            // Get the doctor's schedule for this appointment date
            $appointmentDate = Carbon::parse($appointment->datetime)->format('Y-m-d');
            $schedule = DoctorSchedule::where('doctor_id', $appointment->doctor_id)
                ->where('date', $appointmentDate)
                ->first();

            // Default duration is 30 minutes
            $duration = $schedule->appointment_duration ?? 30;
            
            // Calculate when the appointment should end
            $appointmentEndTime = Carbon::parse($appointment->datetime)->addMinutes($duration);
            
            // If current time is past the appointment end time, mark as completed
            if ($now->greaterThan($appointmentEndTime)) {
                $appointment->status = 'completed';
                $appointment->save();
            }
        }
    }

    /**
     * Get today's appointments for doctor (Doctor only)
     * GET /api/appointments/doctor/today
     */
    public function doctorTodayAppointments()
    {
        try {
            $user = Auth::user();
            
            // Check if user is authenticated
            if (!$user) {
                return response()->json(['message' => 'Unauthenticated'], 401);
            }
            
            // Only doctors can view their appointments
            if ($user->role !== 'doctor') {
                return response()->json(['message' => 'Only doctors can view doctor appointments'], 403);
            }

            // Auto-complete expired appointments
            $this->autoCompleteExpiredAppointments();

            $today = Carbon::today();
            $appointments = Appointment::where('doctor_id', $user->id)
                ->whereDate('datetime', $today)
                ->where('status', '!=', 'cancelled')
                ->with(['patient'])
                ->orderBy('datetime', 'asc')
                ->get();

            return response()->json($appointments);
        } catch (\Exception $e) {
            Log::error('Error in doctorTodayAppointments: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while fetching appointments',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get all appointments (Admin only)
     * GET /api/appointments/all
     */
    public function allAppointments()
    {
        // Only admins can view all appointments
        if (Auth::user()->role !== 'admin') {
            return response()->json(['message' => 'Only admins can view all appointments'], 403);
        }

        $appointments = Appointment::with(['patient', 'doctor'])
            ->orderBy('datetime', 'desc')
            ->get();

        return response()->json($appointments);
    }

    /**
     * Update appointment (Doctor or Admin can update)
     * PUT /api/appointments/{appointment}
     */
    public function update(Request $request, Appointment $appointment)
    {
        try {
            $user = Auth::user();
            
            // Check permissions: Doctor can only update their own appointments, Admin can update any
            if ($user->role === 'doctor' && $appointment->doctor_id !== $user->id) {
                return response()->json([
                    'message' => 'Unauthorized. You can only update your own appointments.'
                ], 403);
            }

            if (!in_array($user->role, ['doctor', 'admin'])) {
                return response()->json([
                    'message' => 'Only doctors and admins can update appointments'
                ], 403);
            }

            $validated = $request->validate([
                'datetime' => 'nullable|date|after:now',
                'status' => 'nullable|in:pending,confirmed,completed,cancelled,rescheduled',
                'reason' => 'nullable|string|max:500',
            ]);

            $oldDatetime = $appointment->datetime;
            $oldStatus = $appointment->status;

            // Update appointment
            if (isset($validated['datetime'])) {
                $appointment->datetime = Carbon::parse($validated['datetime']);
            }
            if (isset($validated['status'])) {
                $appointment->status = $validated['status'];
            }
            if (isset($validated['reason'])) {
                $appointment->reason = $validated['reason'];
            }

            $appointment->save();
            $appointment->load(['doctor', 'patient']);

            // Create notifications based on changes
            try {
                // If status changed to cancelled
                if ($oldStatus !== 'cancelled' && $appointment->status === 'cancelled') {
                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Cancelled',
                        'message' => "Your appointment with Dr. {$appointment->doctor->name} on {$oldDatetime->format('Y-m-d H:i')} has been cancelled.",
                        'type' => 'appointment',
                    ]);
                }
                // If status changed to rescheduled or datetime changed
                elseif ($oldDatetime->format('Y-m-d H:i') !== $appointment->datetime->format('Y-m-d H:i')) {
                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Rescheduled',
                        'message' => "Your appointment with Dr. {$appointment->doctor->name} has been rescheduled from {$oldDatetime->format('Y-m-d H:i')} to {$appointment->datetime->format('Y-m-d H:i')}.",
                        'type' => 'appointment',
                    ]);
                }
                // If status changed to confirmed
                elseif ($oldStatus !== 'confirmed' && $appointment->status === 'confirmed') {
                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Confirmed',
                        'message' => "Your appointment with Dr. {$appointment->doctor->name} on {$appointment->datetime->format('Y-m-d H:i')} has been confirmed.",
                        'type' => 'appointment',
                    ]);
                }
            } catch (\Exception $e) {
                Log::error('Failed to create notifications: ' . $e->getMessage());
            }

            return response()->json([
                'message' => 'Appointment updated successfully',
                'appointment' => $appointment,
            ]);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Error updating appointment: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while updating the appointment',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Delete/Cancel appointment (Doctor, Admin, or Patient can cancel)
     * DELETE /api/appointments/{appointment}
     */
    public function destroy(Appointment $appointment)
    {
        try {
            $user = Auth::user();
            
            // Check permissions
            $canDelete = false;
            if ($user->role === 'admin') {
                $canDelete = true;
            } elseif ($user->role === 'doctor' && $appointment->doctor_id === $user->id) {
                $canDelete = true;
            } elseif ($user->role === 'patient' && $appointment->patient_id === $user->id) {
                $canDelete = true;
            }

            if (!$canDelete) {
                return response()->json([
                    'message' => 'Unauthorized to delete this appointment'
                ], 403);
            }

            $appointment->load(['doctor', 'patient']);
            $appointmentDatetime = $appointment->datetime;
            $doctorName = $appointment->doctor->name ?? 'Doctor';
            $patientName = $appointment->patient->name ?? 'Patient';

            // Create notification if doctor/admin is cancelling
            if (in_array($user->role, ['doctor', 'admin']) && $appointment->patient_id) {
                try {
                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Cancelled',
                        'message' => "Your appointment with Dr. {$doctorName} on {$appointmentDatetime->format('Y-m-d H:i')} has been cancelled.",
                        'type' => 'appointment',
                    ]);
                } catch (\Exception $e) {
                    Log::error('Failed to create notification: ' . $e->getMessage());
                }
            }

            $appointment->delete();

            return response()->json([
                'message' => 'Appointment cancelled successfully'
            ]);
        } catch (\Exception $e) {
            Log::error('Error deleting appointment: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while cancelling the appointment',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Complete an appointment manually (Doctor only)
     * POST /api/appointments/{appointment}/complete
     */
    public function complete($appointmentId)
    {
        try {
            $user = Auth::user();
            
            if (!$user) {
                return response()->json(['message' => 'Unauthenticated'], 401);
            }
            
            // Only doctors can complete appointments
            if ($user->role !== 'doctor') {
                return response()->json([
                    'message' => 'Only doctors can complete appointments'
                ], 403);
            }
            
            // Find the appointment
            $appointment = Appointment::find($appointmentId);
            if (!$appointment) {
                return response()->json([
                    'message' => 'Appointment not found'
                ], 404);
            }
            
            // Doctor can only complete their own appointments
            if ($appointment->doctor_id !== $user->id) {
                return response()->json([
                    'message' => 'Unauthorized. You can only complete your own appointments.'
                ], 403);
            }
            
            // Check if appointment is already completed or cancelled
            if ($appointment->status === 'completed') {
                return response()->json([
                    'message' => 'This appointment is already completed'
                ], 400);
            }
            
            if ($appointment->status === 'cancelled') {
                return response()->json([
                    'message' => 'Cannot complete a cancelled appointment'
                ], 400);
            }
            
            // Update status to completed
            $appointment->status = 'completed';
            $appointment->save();
            $appointment->load(['doctor', 'patient']);
            
            // Create notification for patient
            if ($appointment->patient && $appointment->doctor) {
                try {
                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Completed',
                        'message' => "Your appointment with Dr. {$appointment->doctor->name} on " . 
                                    Carbon::parse($appointment->datetime)->format('M d, Y \a\t h:i A') . 
                                    " has been completed.",
                        'type' => 'appointment_completed',
                        'read' => false,
                    ]);
                } catch (\Exception $e) {
                    Log::error('Failed to create notification: ' . $e->getMessage());
                }
            }
            
            return response()->json([
                'message' => 'Appointment completed successfully',
                'appointment' => $appointment
            ]);
        } catch (\Exception $e) {
            Log::error('Error completing appointment: ' . $e->getMessage());
            Log::error('Stack trace: ' . $e->getTraceAsString());
            return response()->json([
                'message' => 'An error occurred while completing the appointment',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Find the next available appointment slot for a doctor
     * @param int $doctorId
     * @param string $startDate (Y-m-d format)
     * @return Carbon|null
     */
    private function findNextAvailableSlot(int $doctorId, string $startDate): ?Carbon
    {
        $currentDate = Carbon::parse($startDate);
        $maxDaysToSearch = 30; // Search up to 30 days ahead
        $daysSearched = 0;

        while ($daysSearched < $maxDaysToSearch) {
            $dateString = $currentDate->format('Y-m-d');

            // Get or create default schedule for this date
            $schedule = DoctorSchedule::where('doctor_id', $doctorId)
                ->where('date', $dateString)
                ->first();

            // If no schedule exists, create a default one
            if (!$schedule) {
                $schedule = DoctorSchedule::create([
                    'doctor_id' => $doctorId,
                    'date' => $dateString,
                    'max_appointments' => 10, // Default: 10 appointments per day
                    'start_time' => '08:00:00',
                    'end_time' => '17:00:00',
                    'appointment_duration' => 30,
                    'is_available' => true,
                ]);
            }

            // Check if schedule is available
            if (!$schedule->is_available) {
                $currentDate->addDay();
                $daysSearched++;
                continue;
            }

            // Count booked appointments for this date
            $bookedCount = Appointment::where('doctor_id', $doctorId)
                ->whereDate('datetime', $dateString)
                ->where('status', '!=', 'cancelled')
                ->count();

            // Check if there are available slots
            if ($bookedCount < $schedule->max_appointments) {
                // Find first available time slot
                $startTime = Carbon::parse($schedule->start_time ?? '08:00:00');
                $endTime = Carbon::parse($schedule->end_time ?? '17:00:00');
                $duration = $schedule->appointment_duration ?? 30; // minutes

                // Get booked times for this date
                $bookedTimes = Appointment::where('doctor_id', $doctorId)
                    ->whereDate('datetime', $dateString)
                    ->where('status', '!=', 'cancelled')
                    ->get()
                    ->map(function ($apt) {
                        return Carbon::parse($apt->datetime)->format('H:i');
                    })
                    ->toArray();

                // Find first available slot
                $currentTime = $startTime->copy();
                while ($currentTime->copy()->addMinutes($duration)->lte($endTime)) {
                    $timeString = $currentTime->format('H:i');
                    if (!in_array($timeString, $bookedTimes)) {
                        return Carbon::parse($dateString . ' ' . $timeString);
                    }
                    $currentTime->addMinutes($duration);
                }
            }

            $currentDate->addDay();
            $daysSearched++;
        }

        return null; // No available slot found
    }

    /**
     * Get doctor's appointments for admin view
     * GET /api/appointments/doctor/{doctorId}
     */
    public function getDoctorAppointmentsForAdmin($doctorId)
    {
        try {
            if (Auth::user()->role !== 'admin') {
                return response()->json(['message' => 'Unauthorized'], 403);
            }

            $doctor = User::find($doctorId);
            if (!$doctor || $doctor->role !== 'doctor') {
                return response()->json(['message' => 'Doctor not found'], 404);
            }

            $appointments = Appointment::where('doctor_id', $doctorId)
                ->with(['patient'])
                ->orderBy('datetime', 'desc')
                ->get();

            return response()->json([
                'doctor' => $doctor,
                'appointments' => $appointments,
                'total_appointments' => $appointments->count(),
                'cancelled_appointments' => $appointments->where('status', 'cancelled')->count(),
                'upcoming_appointments' => $appointments->where('datetime', '>', now())->where('status', '!=', 'cancelled')->count(),
            ]);
        } catch (\Exception $e) {
            Log::error('Error fetching doctor appointments: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get appointment statistics for admin
     * GET /api/appointments/statistics
     */
    public function getStatistics()
    {
        try {
            if (Auth::user()->role !== 'admin') {
                return response()->json(['message' => 'Unauthorized'], 403);
            }

            $doctors = User::where('role', 'doctor')->get();
            $statistics = [];

            foreach ($doctors as $doctor) {
                $appointments = Appointment::where('doctor_id', $doctor->id)->get();
                $statistics[] = [
                    'doctor_id' => $doctor->id,
                    'doctor_name' => $doctor->name,
                    'doctor_email' => $doctor->email,
                    'total_appointments' => $appointments->count(),
                    'upcoming_appointments' => $appointments->where('datetime', '>', now())->where('status', '!=', 'cancelled')->count(),
                    'completed_appointments' => $appointments->where('status', 'completed')->count(),
                    'cancelled_appointments' => $appointments->where('status', 'cancelled')->count(),
                    'pending_appointments' => $appointments->where('status', 'pending')->count(),
                    'confirmed_appointments' => $appointments->where('status', 'confirmed')->orWhere('status', 'booked')->count(),
                ];
            }

            return response()->json($statistics);
        } catch (\Exception $e) {
            Log::error('Error fetching statistics: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }
}
