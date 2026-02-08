import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { TranslationService } from '../services/translation.service';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css'
})
export class SettingsComponent implements OnInit, OnDestroy {
  profileForm: FormGroup;
  passwordForm: FormGroup;
  currentUser: any = null;
  isLoading = false;
  isSubmittingProfile = false;
  isSubmittingPassword = false;
  errorMessage = '';
  successMessage = '';
  profileImagePreview: string | null = null;
  selectedImageFile: File | null = null;
  private subscriptions: Subscription[] = [];

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    public translationService: TranslationService
  ) {
    this.profileForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      profile_image: ['']
    });

    this.passwordForm = this.fb.group({
      current_password: ['', [Validators.required]],
      new_password: ['', [Validators.required, Validators.minLength(6)]],
      new_password_confirmation: ['', [Validators.required]]
    }, { validators: this.passwordMatchValidator.bind(this) });
    
    // Subscribe to password changes to re-validate
    const newPasswordSub = this.passwordForm.get('new_password')?.valueChanges.subscribe(() => {
      this.passwordForm.get('new_password_confirmation')?.updateValueAndValidity();
    });
    if (newPasswordSub) {
      this.subscriptions.push(newPasswordSub);
    }
    
    const confirmPasswordSub = this.passwordForm.get('new_password_confirmation')?.valueChanges.subscribe(() => {
      this.passwordForm.get('new_password_confirmation')?.updateValueAndValidity();
    });
    if (confirmPasswordSub) {
      this.subscriptions.push(confirmPasswordSub);
    }
  }

  ngOnInit() {
    this.loadUserData();
  }

  loadUserData() {
    this.currentUser = this.authService.getCurrentUser();
    if (this.currentUser) {
      this.profileForm.patchValue({
        name: this.currentUser.name || '',
        email: this.currentUser.email || '',
        profile_image: this.currentUser.profile_image || ''
      });
      this.profileImagePreview = this.currentUser.profile_image || this.getDefaultImage();
    } else {
      this.authService.getMe().subscribe({
        next: (response) => {
          this.currentUser = response.user || response;
          this.profileForm.patchValue({
            name: this.currentUser.name || '',
            email: this.currentUser.email || '',
            profile_image: this.currentUser.profile_image || ''
          });
          this.profileImagePreview = this.currentUser.profile_image || this.getDefaultImage();
        },
        error: (error) => {
          console.error('Error loading user data:', error);
        }
      });
    }
  }

  passwordMatchValidator(form: FormGroup) {
    const newPassword = form.get('new_password');
    const confirmPassword = form.get('new_password_confirmation');
    
    if (!newPassword || !confirmPassword) {
      return null;
    }
    
    // Clear previous errors
    if (confirmPassword.errors && confirmPassword.errors['passwordMismatch']) {
      delete confirmPassword.errors['passwordMismatch'];
      if (Object.keys(confirmPassword.errors).length === 0) {
        confirmPassword.setErrors(null);
      } else {
        confirmPassword.setErrors(confirmPassword.errors);
      }
    }
    
    // Check if passwords match
    if (newPassword.value && confirmPassword.value && newPassword.value !== confirmPassword.value) {
      confirmPassword.setErrors({ ...confirmPassword.errors, passwordMismatch: true });
      return { passwordMismatch: true };
    }
    
    return null;
  }

  onImageSelected(event: any): void {
    const target = event?.target as HTMLInputElement;
    const file = target?.files?.[0];
    
    if (!file) {
      return;
    }

    // Check file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      this.errorMessage = this.translate('settings.imageTooLarge');
      this.selectedImageFile = null;
      this.profileForm.patchValue({ profile_image: null });
      return;
    }
    
    // Check file type
    if (!file.type.startsWith('image/')) {
      this.errorMessage = this.translate('settings.invalidImageType');
      this.selectedImageFile = null;
      this.profileForm.patchValue({ profile_image: null });
      return;
    }

    this.selectedImageFile = file;
    this.errorMessage = '';
    this.isSubmittingProfile = false;
    
    // Compress and resize image before converting to base64
    this.compressImage(file, 800, 0.7).then((compressedBase64: string) => {
      this.profileImagePreview = compressedBase64;
      this.profileForm.patchValue({ profile_image: compressedBase64 });
      console.log('Image compressed. Size:', (compressedBase64.length / 1024).toFixed(2), 'KB');
    }).catch((error) => {
      console.error('Image compression error:', error);
      this.errorMessage = this.translate('settings.imageReadError');
      this.selectedImageFile = null;
      this.profileForm.patchValue({ profile_image: null });
    });
  }

  private compressImage(file: File, maxWidth: number = 800, quality: number = 0.7): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e: any) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          // Calculate new dimensions
          if (width > maxWidth) {
            height = (height * maxWidth) / width;
            width = maxWidth;
          }

          canvas.width = width;
          canvas.height = height;

          // Draw and compress
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not get canvas context'));
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          
          // Convert to base64 with compression
          const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
          resolve(compressedBase64);
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  onSubmitProfile() {
    if (this.profileForm.valid) {
      this.isSubmittingProfile = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData: any = {
        name: this.profileForm.value.name,
        email: this.profileForm.value.email
      };

      // Always include profile_image if it exists (even if same, to allow updates)
      if (this.profileForm.value.profile_image && 
          this.profileForm.value.profile_image !== '') {
        const imageSize = this.profileForm.value.profile_image.length;
        console.log('Image size (base64):', (imageSize / 1024).toFixed(2), 'KB');
        console.log('Image preview:', this.profileImagePreview ? 'Yes' : 'No');
        formData.profile_image = this.profileForm.value.profile_image;
      } else {
        console.log('No image to send');
      }

      console.log('Sending profile update:', {
        name: formData.name,
        email: formData.email,
        hasImage: !!formData.profile_image,
        imageSize: formData.profile_image ? (formData.profile_image.length / 1024).toFixed(2) + ' KB' : 'N/A'
      });

      this.authService.updateProfile(formData).subscribe({
        next: (response) => {
          this.isSubmittingProfile = false;
          this.successMessage = this.translate('settings.profileUpdateSuccess');
          this.errorMessage = '';
          
          // Update current user with response
          if (response.user) {
            this.currentUser = response.user;
            this.profileImagePreview = response.user.profile_image || this.getDefaultImage();
            // Update localStorage
            localStorage.setItem('user', JSON.stringify(response.user));
          }
          
          // Reload user data to ensure sync
          this.loadUserData();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.isSubmittingProfile = false;
          console.error('Profile update error:', error);
          console.error('Error status:', error.status);
          console.error('Error body:', error.error);
          
          if (error.status === 0) {
            this.errorMessage = this.translate('settings.networkError');
          } else if (error.error?.errors) {
            // Validation errors
            const errors = error.error.errors;
            const errorMessages = Object.values(errors).flat();
            this.errorMessage = errorMessages.join(', ') || this.translate('settings.profileUpdateFailed');
          } else if (error.error?.error) {
            // Backend error message (from error.error.error)
            this.errorMessage = error.error.error || error.error.message || this.translate('settings.profileUpdateFailed');
          } else {
            this.errorMessage = error.error?.message || error.message || this.translate('settings.profileUpdateFailed');
          }
        }
      });
    } else {
      this.markFormGroupTouched(this.profileForm);
    }
  }

  onSubmitPassword() {
    if (this.passwordForm.valid) {
      this.isSubmittingPassword = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData = {
        current_password: this.passwordForm.value.current_password,
        new_password: this.passwordForm.value.new_password,
        new_password_confirmation: this.passwordForm.value.new_password_confirmation
      };

      this.authService.changePassword(
        formData.current_password,
        formData.new_password,
        formData.new_password_confirmation
      ).subscribe({
        next: (response) => {
          this.isSubmittingPassword = false;
          this.successMessage = this.translate('settings.passwordChangeSuccess');
          this.passwordForm.reset();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.isSubmittingPassword = false;
          this.errorMessage = error.error?.message || this.translate('settings.passwordChangeFailed');
        }
      });
    } else {
      this.markFormGroupTouched(this.passwordForm);
    }
  }

  getDefaultImage(): string {
    if (!this.currentUser) return 'https://via.placeholder.com/150?text=U';
    const initials = this.currentUser.name ? this.currentUser.name.split(' ').map((n: string) => n[0]).join('') : 'U';
    const role = this.currentUser.role || 'user';
    switch (role) {
      case 'admin': return `https://via.placeholder.com/150?text=AD`;
      case 'doctor': return `https://via.placeholder.com/150?text=DR`;
      case 'patient': return `https://via.placeholder.com/150?text=PT`;
      case 'pharmacist': return `https://via.placeholder.com/150?text=PH`;
      default: return `https://via.placeholder.com/150?text=${initials}`;
    }
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  private markFormGroupTouched(formGroup: FormGroup) {
    Object.keys(formGroup.controls).forEach(key => {
      const control = formGroup.get(key);
      control?.markAsTouched();
    });
  }

  ngOnDestroy(): void {
    // Unsubscribe from all subscriptions to prevent memory leaks
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }
}
