<?php

namespace App\Http\Controllers;

use App\Models\DrugReservation;
use App\Models\Drug;
use App\Models\Notification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class DrugReservationController extends Controller
{
    
    public function store(Request $request)
    {
        try {
            // Only patients can reserve drugs
            if (Auth::user()->role !== 'patient') {
                return response()->json([
                    'message' => 'Only patients can reserve drugs'
                ], 403);
            }

            $validated = $request->validate([
                'drug_id' => 'required|exists:drugs,id',
                'quantity' => 'required|integer|min:1|max:1000',
                'notes' => 'nullable|string|max:500',
            ]);

            $drug = Drug::find($validated['drug_id']);
            if (!$drug) {
                return response()->json(['message' => 'Drug not found'], 404);
            }

            // All orders require approval (regardless of quantity or stock availability)
            $reservation = DrugReservation::create([
                'patient_id' => Auth::id(),
                'drug_id' => $validated['drug_id'],
                'quantity' => $validated['quantity'],
                'status' => 'pending_approval',
                'priority' => 0,
                'notes' => $validated['notes'] ?? null,
            ]);

            $reservation->load(['drug', 'patient']);

            // Notify admin and pharmacist about pending approval
            try {
                $admins = \App\Models\User::whereIn('role', ['admin', 'pharmacist'])->get();
                foreach ($admins as $admin) {
                    Notification::create([
                        'user_id' => $admin->id,
                        'title' => 'Drug Order Requires Approval',
                        'message' => "Patient {$reservation->patient->name} requested {$validated['quantity']} units of {$drug->name}. Current stock: {$drug->stock} units. This order requires your approval.",
                        'type' => 'pharmacy',
                    ]);
                }
            } catch (\Exception $e) {
                Log::error('Failed to create admin notification: ' . $e->getMessage());
            }

            // Notify patient that order is pending approval
            try {
                Notification::create([
                    'user_id' => Auth::id(),
                    'title' => 'Order Pending Approval',
                    'message' => "Your order for {$validated['quantity']} units of {$drug->name} is pending approval. You will be notified once it's approved or rejected.",
                    'type' => 'pharmacy',
                ]);
            } catch (\Exception $e) {
                Log::error('Failed to create patient notification: ' . $e->getMessage());
            }

            return response()->json([
                'message' => 'Your order is pending approval. You will be notified once it\'s approved or rejected.',
                'reservation' => $reservation,
                'pending_approval' => true
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Error creating drug reservation: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while creating the reservation',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get patient's reservations
     * GET /api/drug-reservations/my
     */
    public function myReservations()
    {
        try {
            $reservations = DrugReservation::where('patient_id', Auth::id())
                ->with(['drug'])
                ->orderBy('created_at', 'desc')
                ->get();

            return response()->json($reservations);
        } catch (\Exception $e) {
            Log::error('Error fetching reservations: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while fetching reservations',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get all pending reservations (Pharmacist/Admin only)
     * GET /api/drug-reservations/pending
     */
    public function pendingReservations(Request $request)
    {
        try {
            $user = Auth::user();
            if (!in_array($user->role, ['pharmacist', 'admin'])) {
                return response()->json([
                    'message' => 'Only pharmacists or admins can view pending reservations'
                ], 403);
            }

            $drugId = $request->query('drug_id');

            $query = DrugReservation::whereIn('status', ['pending', 'pending_approval'])
                ->with(['drug', 'patient']);

            if ($drugId) {
                $query->where('drug_id', $drugId);
            }

            $reservations = $query->orderBy('priority', 'asc')
                ->orderBy('created_at', 'asc')
                ->get();

            return response()->json($reservations);
        } catch (\Exception $e) {
            Log::error('Error fetching pending reservations: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while fetching pending reservations',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Cancel a reservation (Patient only)
     * DELETE /api/drug-reservations/{reservation}
     */
    public function cancel(DrugReservation $reservation)
    {
        try {
            // Only the patient who made the reservation can cancel it
            if ($reservation->patient_id !== Auth::id()) {
                return response()->json([
                    'message' => 'Unauthorized to cancel this reservation'
                ], 403);
            }

            if (!in_array($reservation->status, ['pending', 'pending_approval'])) {
                return response()->json([
                    'message' => 'Only pending reservations can be cancelled'
                ], 422);
            }

            $reservation->status = 'cancelled';
            $reservation->save();

            return response()->json([
                'message' => 'Reservation cancelled successfully',
                'reservation' => $reservation
            ]);
        } catch (\Exception $e) {
            Log::error('Error cancelling reservation: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while cancelling the reservation',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Approve a pending approval reservation (Pharmacist/Admin only)
     * POST /api/drug-reservations/{reservation}/approve
     */
    public function approve(DrugReservation $reservation)
    {
        try {
            $user = Auth::user();
            if (!in_array($user->role, ['pharmacist', 'admin'])) {
                return response()->json([
                    'message' => 'Only pharmacists or admins can approve reservations'
                ], 403);
            }

            if ($reservation->status !== 'pending_approval') {
                return response()->json([
                    'message' => 'This reservation does not require approval'
                ], 422);
            }

            $drug = $reservation->drug;
            
            // Check if drug is available in stock
            if ($drug->stock >= $reservation->quantity) {
                // Fulfill the order
                $drug->stock -= $reservation->quantity;
                $drug->save();
                
                $reservation->status = 'fulfilled';
                $reservation->save();

                // Notify patient
                try {
                    Notification::create([
                        'user_id' => $reservation->patient_id,
                        'title' => 'Order Approved and Ready',
                        'message' => "Your order for {$reservation->quantity} units of {$drug->name} has been approved and is ready. Please visit the pharmacy to collect it.",
                        'type' => 'pharmacy',
                    ]);
                } catch (\Exception $e) {
                    Log::error('Failed to create patient notification: ' . $e->getMessage());
                }

                return response()->json([
                    'message' => 'Reservation approved and fulfilled successfully',
                    'reservation' => $reservation->fresh(['drug', 'patient']),
                    'fulfilled' => true
                ]);
            } else {
                // Change to pending (waiting for stock)
                $lastReservation = DrugReservation::where('drug_id', $drug->id)
                    ->where('status', 'pending')
                    ->orderBy('priority', 'desc')
                    ->orderBy('created_at', 'desc')
                    ->first();

                $priority = $lastReservation ? $lastReservation->priority + 1 : 1;
                
                $reservation->status = 'pending';
                $reservation->priority = $priority;
                $reservation->save();

                // Notify patient
                try {
                    Notification::create([
                        'user_id' => $reservation->patient_id,
                        'title' => 'Order Approved',
                        'message' => "Your order for {$reservation->quantity} units of {$drug->name} has been approved. You will be notified when the drug becomes available.",
                        'type' => 'pharmacy',
                    ]);
                } catch (\Exception $e) {
                    Log::error('Failed to create patient notification: ' . $e->getMessage());
                }

                return response()->json([
                    'message' => 'Reservation approved. Waiting for stock availability.',
                    'reservation' => $reservation->fresh(['drug', 'patient']),
                    'pending_stock' => true
                ]);
            }
        } catch (\Exception $e) {
            Log::error('Error approving reservation: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while approving the reservation',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Reject a pending approval reservation (Pharmacist/Admin only)
     * POST /api/drug-reservations/{reservation}/reject
     */
    public function reject(DrugReservation $reservation)
    {
        try {
            $user = Auth::user();
            if (!in_array($user->role, ['pharmacist', 'admin'])) {
                return response()->json([
                    'message' => 'Only pharmacists or admins can reject reservations'
                ], 403);
            }

            if ($reservation->status !== 'pending_approval') {
                return response()->json([
                    'message' => 'This reservation does not require approval'
                ], 422);
            }

            $drug = $reservation->drug;
            $reservation->status = 'cancelled';
            $reservation->save();

            // Notify patient
            try {
                Notification::create([
                    'user_id' => $reservation->patient_id,
                    'title' => 'Order Rejected',
                    'message' => "Your order for {$reservation->quantity} units of {$drug->name} has been rejected. Please contact the pharmacy for more information.",
                    'type' => 'pharmacy',
                ]);
            } catch (\Exception $e) {
                Log::error('Failed to create patient notification: ' . $e->getMessage());
            }

            return response()->json([
                'message' => 'Reservation rejected successfully',
                'reservation' => $reservation->fresh(['drug', 'patient'])
            ]);
        } catch (\Exception $e) {
            Log::error('Error rejecting reservation: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while rejecting the reservation',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }
}
