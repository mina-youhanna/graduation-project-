<?php

namespace App\Http\Controllers;

use App\Models\DoctorSchedule;
use App\Models\User;
use App\Models\Appointment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Carbon\Carbon;

class DoctorScheduleController extends Controller
{
    /**
     * Create or update doctor schedule (Doctor or Admin only)
     * POST /api/doctor-schedules
     */
    public function store(Request $request)
    {
        try {
            $user = Auth::user();
            
            // Only doctor or admin can create schedules
            if (!in_array($user->role, ['doctor', 'admin'])) {
                return response()->json([
                    'message' => 'Only doctors or admins can create schedules'
                ], 403);
            }

            $validated = $request->validate([
                'doctor_id' => 'required|exists:users,id',
                'date' => 'required|date|after_or_equal:today',
                'max_appointments' => 'required|integer|min:1|max:100',
                'start_time' => 'nullable|date_format:H:i',
                'end_time' => 'nullable|date_format:H:i',
                'appointment_duration' => 'nullable|integer|min:15|max:120',
                'is_available' => 'nullable|boolean',
            ]);

            // Verify doctor exists and is actually a doctor
            $doctor = User::find($validated['doctor_id']);
            if (!$doctor) {
                return response()->json(['message' => 'Doctor not found'], 404);
            }
            
            if ($doctor->role !== 'doctor') {
                return response()->json([
                    'message' => 'Invalid doctor. User must have doctor role'
                ], 422);
            }

            // If user is doctor, they can only create schedules for themselves
            if ($user->role === 'doctor' && $user->id !== $doctor->id) {
                return response()->json([
                    'message' => 'Doctors can only create schedules for themselves'
                ], 403);
            }

            // Create or update schedule
            $schedule = DoctorSchedule::updateOrCreate(
                [
                    'doctor_id' => $validated['doctor_id'],
                    'date' => $validated['date'],
                ],
                [
                    'max_appointments' => $validated['max_appointments'],
                    'start_time' => $validated['start_time'] ?? '09:00:00',
                    'end_time' => $validated['end_time'] ?? '17:00:00',
                    'appointment_duration' => $validated['appointment_duration'] ?? 30,
                    'is_available' => $validated['is_available'] ?? true,
                ]
            );

            $schedule->load('doctor');

            return response()->json([
                'message' => 'Schedule created/updated successfully',
                'schedule' => $schedule,
                'available_slots' => $schedule->available_slots,
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Error creating schedule: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while creating the schedule',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get doctor schedules
     * GET /api/doctor-schedules
     */
    public function index(Request $request)
    {
        try {
            $user = Auth::user();
            $doctorId = $request->query('doctor_id');

            // If user is doctor, they can only see their own schedules
            if ($user->role === 'doctor') {
                $doctorId = $user->id;
            } elseif ($user->role !== 'admin' && $doctorId && $doctorId != $user->id) {
                return response()->json([
                    'message' => 'Unauthorized to view other doctors\' schedules'
                ], 403);
            }

            $query = DoctorSchedule::with('doctor')
                ->where('date', '>=', Carbon::today());

            if ($doctorId) {
                $query->where('doctor_id', $doctorId);
            }

            $schedules = $query->orderBy('date', 'asc')
                ->orderBy('doctor_id', 'asc')
                ->get()
                ->map(function ($schedule) {
                    return [
                        'id' => $schedule->id,
                        'doctor_id' => $schedule->doctor_id,
                        'doctor_name' => $schedule->doctor->name ?? 'N/A',
                        'date' => $schedule->date instanceof \Carbon\Carbon 
                            ? $schedule->date->format('Y-m-d') 
                            : Carbon::parse($schedule->date)->format('Y-m-d'),
                        'max_appointments' => $schedule->max_appointments,
                        'booked_count' => $schedule->booked_count,
                        'available_slots' => $schedule->available_slots,
                        'start_time' => $schedule->start_time,
                        'end_time' => $schedule->end_time,
                        'appointment_duration' => $schedule->appointment_duration,
                        'is_available' => $schedule->is_available,
                    ];
                });

            return response()->json($schedules);
        } catch (\Exception $e) {
            Log::error('Error fetching schedules: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while fetching schedules',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get available slots for a doctor on a specific date
     * GET /api/doctor-schedules/available-slots
     */
    public function availableSlots(Request $request)
    {
        try {
            $validated = $request->validate([
                'doctor_id' => 'required|exists:users,id',
                'date' => 'required|date|after_or_equal:today',
            ]);

            $doctor = User::find($validated['doctor_id']);
            if (!$doctor || $doctor->role !== 'doctor') {
                return response()->json(['message' => 'Doctor not found'], 404);
            }

            $schedule = DoctorSchedule::where('doctor_id', $validated['doctor_id'])
                ->where('date', $validated['date'])
                ->first();

            if (!$schedule || !$schedule->is_available) {
                return response()->json([
                    'message' => 'No schedule available for this date',
                    'available_slots' => 0,
                    'time_slots' => [],
                ]);
            }

            // Generate time slots based on schedule
            $timeSlots = $this->generateTimeSlots($schedule, $validated['date']);

            return response()->json([
                'doctor_id' => $doctor->id,
                'doctor_name' => $doctor->name,
                'date' => $validated['date'],
                'max_appointments' => $schedule->max_appointments,
                'booked_count' => $schedule->booked_count,
                'available_slots' => $schedule->available_slots,
                'is_available' => $schedule->is_available,
                'time_slots' => $timeSlots,
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Error fetching available slots: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while fetching available slots',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Generate time slots for a schedule
     */
    private function generateTimeSlots($schedule, $date)
    {
        $startTime = Carbon::parse($schedule->start_time ?? '08:00:00');
        $endTime = Carbon::parse($schedule->end_time ?? '17:00:00');
        $duration = $schedule->appointment_duration ?? 30; // minutes
        
        // Get booked appointments for this date
        $bookedAppointments = Appointment::where('doctor_id', $schedule->doctor_id)
            ->whereDate('datetime', $date)
            ->where('status', '!=', 'cancelled')
            ->get()
            ->map(function ($apt) {
                return Carbon::parse($apt->datetime)->format('H:i');
            })
            ->toArray();

        $slots = [];
        $currentTime = $startTime->copy();
        
        while ($currentTime->copy()->addMinutes($duration)->lte($endTime)) {
            $slotTime = $currentTime->format('H:i');
            $isBooked = in_array($slotTime, $bookedAppointments);
            
            $slots[] = [
                'time' => $slotTime,
                'datetime' => Carbon::parse($date . ' ' . $slotTime)->format('Y-m-d H:i:s'),
                'is_available' => !$isBooked,
                'display_time' => $currentTime->format('h:i A'),
            ];
            
            $currentTime->addMinutes($duration);
        }

        return $slots;
    }

    /**
     * Update a schedule (Doctor or Admin only)
     * PUT /api/doctor-schedules/{schedule}
     */
    public function update(Request $request, DoctorSchedule $schedule)
    {
        try {
            $user = Auth::user();
            
            // Only doctor (for their own schedule) or admin can update
            if ($user->role === 'doctor' && $schedule->doctor_id !== $user->id) {
                return response()->json([
                    'message' => 'Unauthorized to update this schedule'
                ], 403);
            }

            if (!in_array($user->role, ['doctor', 'admin'])) {
                return response()->json([
                    'message' => 'Only doctors or admins can update schedules'
                ], 403);
            }

            $validated = $request->validate([
                'doctor_id' => 'sometimes|exists:users,id', // Allow admin to change doctor
                'date' => 'sometimes|date|after_or_equal:today',
                'max_appointments' => 'sometimes|integer|min:1|max:100',
                'start_time' => 'nullable|date_format:H:i',
                'end_time' => 'nullable|date_format:H:i',
                'appointment_duration' => 'nullable|integer|min:15|max:120',
                'is_available' => 'nullable|boolean',
            ]);

            // Check if max_appointments is being reduced
            if (isset($validated['max_appointments'])) {
                $bookedCount = Appointment::where('doctor_id', $schedule->doctor_id)
                    ->whereDate('datetime', $schedule->date)
                    ->where('status', '!=', 'cancelled')
                    ->count();
                
                if ($validated['max_appointments'] < $bookedCount) {
                    // Auto-reschedule excess appointments
                    $excessCount = $bookedCount - $validated['max_appointments'];
                    $excessAppointments = Appointment::where('doctor_id', $schedule->doctor_id)
                        ->whereDate('datetime', $schedule->date)
                        ->where('status', '!=', 'cancelled')
                        ->orderBy('datetime', 'asc')
                        ->limit($excessCount)
                        ->get();
                    
                    $rescheduledCount = 0;
                    $schedule->load('doctor'); // Load doctor relationship
                    $doctorName = $schedule->doctor->name ?? 'Doctor';
                    
                    foreach ($excessAppointments as $appointment) {
                        // Find next available slot
                        $nextSlot = $this->findNextAvailableSlot($schedule->doctor_id, $schedule->date);
                        if ($nextSlot) {
                            $appointment->datetime = $nextSlot;
                            $appointment->status = 'rescheduled';
                            $appointment->save();
                            
                            // Notify patient
                            try {
                                \App\Models\Notification::create([
                                    'user_id' => $appointment->patient_id,
                                    'title' => 'Appointment Auto-Rescheduled',
                                    'message' => "Your appointment with Dr. {$doctorName} has been automatically rescheduled to {$nextSlot->format('Y-m-d H:i')} due to schedule changes.",
                                    'type' => 'appointment',
                                ]);
                            } catch (\Exception $e) {
                                Log::error('Failed to create notification: ' . $e->getMessage());
                            }
                            
                            $rescheduledCount++;
                        } else {
                            // If no slot found, return error
                            return response()->json([
                                'message' => "Cannot reduce max appointments. Unable to find available slots for {$excessCount} excess appointment(s).",
                                'booked_count' => $bookedCount,
                                'requested_max' => $validated['max_appointments']
                            ], 422);
                        }
                    }
                    
                    // Log rescheduling
                    if ($rescheduledCount > 0) {
                        Log::info("Auto-rescheduled {$rescheduledCount} appointment(s) due to max_appointments reduction");
                    }
                }
            }

            // Update schedule fields
            if (isset($validated['doctor_id']) && $user->role === 'admin') {
                // Only admin can change doctor
                $doctor = User::find($validated['doctor_id']);
                if ($doctor && $doctor->role === 'doctor') {
                    $schedule->doctor_id = $validated['doctor_id'];
                }
            }
            if (isset($validated['date'])) {
                $schedule->date = $validated['date'];
            }
            if (isset($validated['max_appointments'])) {
                $schedule->max_appointments = $validated['max_appointments'];
            }
            if (isset($validated['start_time'])) {
                $schedule->start_time = $validated['start_time'];
            }
            if (isset($validated['end_time'])) {
                $schedule->end_time = $validated['end_time'];
            }
            if (isset($validated['appointment_duration'])) {
                $schedule->appointment_duration = $validated['appointment_duration'];
            }
            if (isset($validated['is_available'])) {
                $schedule->is_available = $validated['is_available'];
            }

            $schedule->save();
            $schedule->load('doctor');

            return response()->json([
                'message' => 'Schedule updated successfully',
                'schedule' => $schedule,
                'available_slots' => $schedule->available_slots,
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Error updating schedule: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while updating the schedule',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Delete a schedule (Doctor or Admin only)
     * DELETE /api/doctor-schedules/{schedule}
     */
    public function destroy(DoctorSchedule $schedule)
    {
        try {
            $user = Auth::user();

            // Only doctor (for their own schedule) or admin can delete
            if ($user->role === 'doctor' && $schedule->doctor_id !== $user->id) {
                return response()->json([
                    'message' => 'Unauthorized to delete this schedule'
                ], 403);
            }

            if (!in_array($user->role, ['doctor', 'admin'])) {
                return response()->json([
                    'message' => 'Only doctors or admins can delete schedules'
                ], 403);
            }

            $schedule->delete();

            return response()->json([
                'message' => 'Schedule deleted successfully'
            ]);
        } catch (\Exception $e) {
            Log::error('Error deleting schedule: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while deleting the schedule',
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
        $currentDate = Carbon::parse($startDate)->addDay(); // Start from next day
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
}
