<?php

namespace App\Console\Commands;

use App\Models\Appointment;
use App\Models\Notification;
use App\Models\DoctorSchedule;
use Illuminate\Console\Command;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;

class SendAppointmentReminders extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'appointments:send-reminders';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Send appointment reminders (30 minutes before and daily morning reminders)';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $now = Carbon::now();
        $reminderTime = $now->copy()->addMinutes(30);
        
        // 1. Send 30-minute reminders
        $this->send30MinuteReminders($now, $reminderTime);
        
        // 2. Send daily morning reminders (between 8 AM and 9 AM)
        if ($now->hour >= 8 && $now->hour < 9 && $now->minute < 30) {
            $this->sendDailyMorningReminders($now);
        }
        
        // 3. Send same-day reminders to patients (once per day, in the morning)
        if ($now->hour >= 8 && $now->hour < 9 && $now->minute < 30) {
            $this->sendSameDayRemindersToPatients($now);
        }
        
        return Command::SUCCESS;
    }

    /**
     * Send reminders 30 minutes before appointments
     */
    private function send30MinuteReminders(Carbon $now, Carbon $reminderTime)
    {
        // Get appointments that start in approximately 30 minutes (between 29-31 minutes)
        $appointments = Appointment::whereIn('status', ['booked', 'confirmed', 'rescheduled'])
            ->whereBetween('datetime', [
                $reminderTime->copy()->subMinute()->format('Y-m-d H:i:s'),
                $reminderTime->copy()->addMinute()->format('Y-m-d H:i:s')
            ])
            ->with(['doctor', 'patient'])
            ->get();

        $count = 0;
        foreach ($appointments as $appointment) {
            // Send reminder to doctor
            if ($appointment->doctor) {
                $existingNotification = Notification::where('user_id', $appointment->doctor_id)
                    ->where('type', 'appointment_reminder_30min')
                    ->where('created_at', '>=', $now->copy()->subHour())
                    ->whereRaw("message LIKE ?", ["%Appointment ID: {$appointment->id}%"])
                    ->first();

                if (!$existingNotification) {
                    Notification::create([
                        'user_id' => $appointment->doctor_id,
                        'title' => 'Appointment Reminder - 30 Minutes',
                        'message' => "You have an appointment with {$appointment->patient->name} in 30 minutes at " . 
                                    Carbon::parse($appointment->datetime)->format('h:i A') . ". Appointment ID: {$appointment->id}",
                        'type' => 'appointment_reminder_30min',
                        'read' => false,
                    ]);
                    $count++;
                }
            }

            // Send reminder to patient
            if ($appointment->patient) {
                $existingNotification = Notification::where('user_id', $appointment->patient_id)
                    ->where('type', 'appointment_reminder_30min')
                    ->where('created_at', '>=', $now->copy()->subHour())
                    ->whereRaw("message LIKE ?", ["%Appointment ID: {$appointment->id}%"])
                    ->first();

                if (!$existingNotification) {
                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Reminder - 30 Minutes',
                        'message' => "You have an appointment with Dr. {$appointment->doctor->name} in 30 minutes at " . 
                                    Carbon::parse($appointment->datetime)->format('h:i A') . ". Appointment ID: {$appointment->id}",
                        'type' => 'appointment_reminder_30min',
                        'read' => false,
                    ]);
                    $count++;
                }
            }
        }

        if ($count > 0) {
            $this->info("Sent {$count} 30-minute reminder(s)");
            Log::info("Sent {$count} 30-minute appointment reminder(s)");
        }
    }

    /**
     * Send daily morning reminders for today's appointments
     */
    private function sendDailyMorningReminders(Carbon $now)
    {
        $today = $now->copy()->startOfDay();
        $tomorrow = $now->copy()->addDay()->startOfDay();

        // Get all appointments for today
        $appointments = Appointment::whereIn('status', ['booked', 'confirmed', 'rescheduled'])
            ->whereBetween('datetime', [
                $today->format('Y-m-d H:i:s'),
                $tomorrow->format('Y-m-d H:i:s')
            ])
            ->with(['doctor', 'patient'])
            ->get();

        // Group appointments by doctor
        $doctorAppointments = [];
        foreach ($appointments as $appointment) {
            if ($appointment->doctor_id) {
                if (!isset($doctorAppointments[$appointment->doctor_id])) {
                    $doctorAppointments[$appointment->doctor_id] = [];
                }
                $doctorAppointments[$appointment->doctor_id][] = $appointment;
            }
        }

        $count = 0;
        // Send reminders to doctors
        foreach ($doctorAppointments as $doctorId => $doctorAppts) {
            $doctor = $doctorAppts[0]->doctor;
            if (!$doctor) {
                continue;
            }

            // Check if we already sent a reminder today
            $existingNotification = Notification::where('user_id', $doctorId)
                ->where('type', 'appointment_daily_reminder')
                ->whereDate('created_at', $today)
                ->first();

            if (!$existingNotification && count($doctorAppts) > 0) {
                $appointmentList = [];
                foreach ($doctorAppts as $apt) {
                    $time = Carbon::parse($apt->datetime)->format('h:i A');
                    $patientName = $apt->patient->name ?? 'Patient';
                    $appointmentList[] = "• {$time} - {$patientName}";
                }
                $appointmentListStr = implode("\n", $appointmentList);

                Notification::create([
                    'user_id' => $doctorId,
                    'title' => 'Today\'s Appointments Reminder',
                    'message' => "You have " . count($doctorAppts) . " appointment(s) scheduled for today:\n\n{$appointmentListStr}",
                    'type' => 'appointment_daily_reminder',
                    'read' => false,
                ]);
                $count++;
            }
        }

        // Send reminders to patients
        foreach ($appointments as $appointment) {
            if ($appointment->patient) {
                $existingNotification = Notification::where('user_id', $appointment->patient_id)
                    ->where('type', 'appointment_daily_reminder')
                    ->whereDate('created_at', $today)
                    ->whereRaw("message LIKE ?", ["%Appointment ID: {$appointment->id}%"])
                    ->first();

                if (!$existingNotification) {
                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Reminder - Today',
                        'message' => "You have an appointment with Dr. {$appointment->doctor->name} today at " . 
                                    Carbon::parse($appointment->datetime)->format('h:i A') . ". Appointment ID: {$appointment->id}",
                        'type' => 'appointment_daily_reminder',
                        'read' => false,
                    ]);
                    $count++;
                }
            }
        }

        if ($count > 0) {
            $this->info("Sent {$count} daily morning reminder(s)");
            Log::info("Sent {$count} daily morning appointment reminder(s)");
        }
    }

    /**
     * Send same-day reminders to patients for their appointments today
     */
    private function sendSameDayRemindersToPatients(Carbon $now)
    {
        $today = $now->copy()->startOfDay();
        $tomorrow = $now->copy()->addDay()->startOfDay();

        // Get all appointments for today
        $appointments = Appointment::whereIn('status', ['booked', 'confirmed', 'rescheduled'])
            ->whereBetween('datetime', [
                $today->format('Y-m-d H:i:s'),
                $tomorrow->format('Y-m-d H:i:s')
            ])
            ->with(['doctor', 'patient'])
            ->get();

        $count = 0;
        foreach ($appointments as $appointment) {
            if ($appointment->patient) {
                // Check if we already sent a reminder today for this appointment
                $existingNotification = Notification::where('user_id', $appointment->patient_id)
                    ->where('type', 'appointment_same_day_reminder')
                    ->whereDate('created_at', $today)
                    ->whereRaw("message LIKE ?", ["%Appointment ID: {$appointment->id}%"])
                    ->first();

                if (!$existingNotification) {
                    $appointmentTime = Carbon::parse($appointment->datetime)->format('h:i A');
                    $appointmentDate = Carbon::parse($appointment->datetime)->format('M d, Y');
                    $doctorName = $appointment->doctor->name ?? 'Doctor';

                    Notification::create([
                        'user_id' => $appointment->patient_id,
                        'title' => 'Appointment Reminder - Today',
                        'message' => "You have an appointment with Dr. {$doctorName} today ({$appointmentDate}) at {$appointmentTime}. Please make sure to arrive on time. Appointment ID: {$appointment->id}",
                        'type' => 'appointment_same_day_reminder',
                        'read' => false,
                    ]);
                    $count++;
                }
            }
        }

        if ($count > 0) {
            $this->info("Sent {$count} same-day reminder(s) to patients");
            Log::info("Sent {$count} same-day appointment reminder(s) to patients");
        }
    }
}
