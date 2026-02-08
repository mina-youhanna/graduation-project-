<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Login user and return token
     * POST /api/login
     */
    public function login(Request $request)
    {
        try {
            $validated = $request->validate([
                'email' => 'required|email',
                'password' => 'required|string|min:6',
            ]);

            if (!Auth::attempt($validated)) {
                return response()->json([
                    'message' => 'Invalid credentials'
                ], 401);
            }

            /** @var \App\Models\User $user */
            $user = Auth::user();
            
            // Check if user is approved (for doctors and pharmacists)
            if (in_array($user->role, ['doctor', 'pharmacist']) && !$user->approved) {
                Auth::logout();
                return response()->json([
                    'message' => 'Your account is pending approval. Please wait for admin approval.',
                    'pending_approval' => true
                ], 403);
            }
            
            $token = $user->createToken('EHR-System-Token')->plainTextToken;

            return response()->json([
                'message' => 'Login successful',
                'token' => $token,
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                    'approved' => $user->approved,
                    'profile_image' => $user->profile_image,
                ]
            ], 200);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Login error: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred during login',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Register a new user
     * POST /api/register
     */
    public function register(Request $request)
    {
        try {
            $validated = $request->validate([
                'name' => 'required|string|max:255',
                'email' => 'required|string|email|max:255|unique:users',
                'password' => 'required|string|min:6|confirmed',
                'role' => 'required|in:patient,doctor,pharmacist,employee',
                'profile_image' => 'sometimes|nullable|string', // Optional profile image
            ]);

            // Set approved status based on role
            // Admins and patients are auto-approved, doctors and pharmacists need approval
            $approved = !in_array($validated['role'], ['doctor', 'pharmacist']);
            
            /** @var \App\Models\User $user */
            $userData = [
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password' => Hash::make($validated['password']),
                'role' => $validated['role'],
                'approved' => $approved,
            ];

            // Add profile_image if provided
            if (isset($validated['profile_image']) && $validated['profile_image'] !== '' && $validated['profile_image'] !== null) {
                $userData['profile_image'] = $validated['profile_image'];
            }

            $user = User::create($userData);
            
            // If doctor or pharmacist, notify admin
            if (!$approved) {
                try {
                    $admins = User::where('role', 'admin')->get();
                    foreach ($admins as $admin) {
                        \App\Models\Notification::create([
                            'user_id' => $admin->id,
                            'title' => 'New User Pending Approval',
                            'message' => "A new {$validated['role']} ({$user->name}) has registered and is waiting for approval.",
                            'type' => 'info',
                        ]);
                    }
                } catch (\Exception $e) {
                    // Log but don't fail registration
                    Log::error('Failed to create admin notification: ' . $e->getMessage());
                }
            }

            $token = $user->createToken('EHR-System-Token')->plainTextToken;

            $response = [
                'message' => 'Registration successful',
                'token' => $token,
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                    'approved' => $user->approved,
                    'profile_image' => $user->profile_image,
                ]
            ];
            
            if (!$approved) {
                $response['message'] = 'Registration successful. Your account is pending approval. You will be notified once approved.';
                $response['pending_approval'] = true;
            }
            
            return response()->json($response, 201);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Registration error: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred during registration',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Logout user and revoke token
     * POST /api/logout
     */
    public function logout(Request $request)
    {
        try {
            $request->user()->currentAccessToken()->delete();

            return response()->json([
                'message' => 'Logout successful'
            ], 200);
        } catch (\Exception $e) {
            Log::error('Logout error: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred during logout',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Get authenticated user information
     * GET /api/me
     */
    public function me(Request $request)
    {
        try {
            $user = $request->user();

            return response()->json([
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                    'approved' => $user->approved,
                    'profile_image' => $user->profile_image,
                    'created_at' => $user->created_at,
                ]
            ], 200);
        } catch (\Exception $e) {
            Log::error('Get user error: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Update user profile
     * PUT /api/profile
     */
    public function updateProfile(Request $request)
    {
        try {
            $user = $request->user();

            // Log request size for debugging
            $requestSize = strlen(json_encode($request->all()));
            Log::info('Update profile request size: ' . ($requestSize / 1024) . ' KB');

            $validated = $request->validate([
                'name' => 'sometimes|required|string|max:255',
                'email' => 'sometimes|required|string|email|max:255|unique:users,email,' . $user->id,
                'profile_image' => 'sometimes|nullable|string', // No max limit for base64 images (stored as text)
            ]);

            if (isset($validated['name'])) {
                $user->name = $validated['name'];
            }

            if (isset($validated['email'])) {
                $user->email = $validated['email'];
            }

            if (isset($validated['profile_image'])) {
                // Log image size for debugging
                $imageSize = strlen($validated['profile_image']);
                Log::info('Profile image size: ' . ($imageSize / 1024) . ' KB');
                Log::info('Profile image first 100 chars: ' . substr($validated['profile_image'], 0, 100));
                
                // Update profile image (even if it's the same, to allow re-saving)
                if ($validated['profile_image'] !== '' && $validated['profile_image'] !== null) {
                    $user->profile_image = $validated['profile_image'];
                    Log::info('Profile image updated successfully');
                } else {
                    $user->profile_image = null;
                    Log::info('Profile image set to null');
                }
            } else {
                Log::info('No profile_image in validated data');
            }

            try {
                $user->save();
            } catch (\Exception $saveException) {
                Log::error('Failed to save user profile: ' . $saveException->getMessage());
                Log::error('Save exception trace: ' . $saveException->getTraceAsString());
                throw $saveException;
            }

            return response()->json([
                'message' => 'Profile updated successfully',
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                    'approved' => $user->approved,
                    'profile_image' => $user->profile_image,
                ]
            ], 200);
        } catch (ValidationException $e) {
            Log::error('Update profile validation error: ' . json_encode($e->errors()));
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Update profile error: ' . $e->getMessage());
            Log::error('Update profile stack trace: ' . $e->getTraceAsString());
            Log::error('Update profile request data size: ' . strlen(json_encode($request->all())) . ' bytes');
            
            // Check if it's a database error related to data size
            $errorMessage = $e->getMessage();
            if (strpos($errorMessage, 'max_allowed_packet') !== false || 
                strpos($errorMessage, 'Data too long') !== false ||
                strpos($errorMessage, 'String data, right truncated') !== false) {
                return response()->json([
                    'message' => 'Image size is too large. Please use a smaller image (max 2MB recommended).',
                    'error' => 'Image too large for database'
                ], 413);
            }
            
            return response()->json([
                'message' => 'An error occurred while updating profile',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }

    /**
     * Change user password
     * POST /api/change-password
     */
    public function changePassword(Request $request)
    {
        try {
            $user = $request->user();

            $validated = $request->validate([
                'current_password' => 'required|string',
                'new_password' => 'required|string|min:6|confirmed',
            ]);

            // Verify current password
            if (!Hash::check($validated['current_password'], $user->password)) {
                return response()->json([
                    'message' => 'Current password is incorrect'
                ], 422);
            }

            // Update password
            $user->password = Hash::make($validated['new_password']);
            $user->save();

            return response()->json([
                'message' => 'Password changed successfully'
            ], 200);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Change password error: ' . $e->getMessage());
            return response()->json([
                'message' => 'An error occurred while changing password',
                'error' => config('app.debug') ? $e->getMessage() : 'Internal server error'
            ], 500);
        }
    }
}
