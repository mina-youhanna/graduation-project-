import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { TranslationService } from '../../services/translation.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent implements OnInit {
  registerForm: FormGroup;
  isLoading = false;
  errorMessage = '';
  successMessage = '';
  profileImagePreview: string | null = null;
  selectedImageFile: File | null = null;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    public translationService: TranslationService
  ) {
    this.registerForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]],
      phone: ['', [Validators.required, Validators.pattern(/^[0-9]{10,11}$/)]],
      role: ['', Validators.required],
      profile_image: ['']
    }, { validators: this.passwordMatchValidator });
  }

  ngOnInit() {
    // Set document direction based on language
    this.translationService.currentLanguage$.subscribe(lang => {
      document.documentElement.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      document.documentElement.setAttribute('lang', lang);
    });
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  selectRole(role: string) {
    this.registerForm.patchValue({ role });
    this.registerForm.get('role')?.markAsTouched();
  }

  passwordMatchValidator(form: FormGroup) {
    const password = form.get('password');
    const confirmPassword = form.get('confirmPassword');

    if (password && confirmPassword && password.value !== confirmPassword.value) {
      confirmPassword.setErrors({ passwordMismatch: true });
      return { passwordMismatch: true };
    }
    return null;
  }

  onSubmit() {
    if (this.registerForm.valid) {
      this.isLoading = true;
      this.errorMessage = '';
      this.successMessage = '';

      const { name, email, password, confirmPassword, phone, role, profile_image } = this.registerForm.value;

      const registerData: any = {
        name, 
        email, 
        password, 
        password_confirmation: confirmPassword,
        role
      };

      // Include profile_image if it exists
      if (profile_image && profile_image !== '') {
        registerData.profile_image = profile_image;
      }

      this.authService.register(registerData).subscribe({
        next: (response) => {
          this.isLoading = false;
          this.successMessage = this.translate('auth.registerSuccess');

          // Auto login after registration
          setTimeout(() => {
            this.authService.login(email, password).subscribe({
              next: (loginResponse) => {
                if (loginResponse.token) {
                  localStorage.setItem('token', loginResponse.token);
                }
                this.router.navigate(['/dashboard']);
              },
              error: () => {
                this.router.navigate(['/login']);
              }
            });
          }, 1500);
        },
        error: (error) => {
          this.isLoading = false;
          this.errorMessage = error.error?.message || this.translate('auth.registerFailed');
        }
      });
    } else {
      this.markFormGroupTouched();
    }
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
      this.registerForm.patchValue({ profile_image: null });
      return;
    }
    
    // Check file type
    if (!file.type.startsWith('image/')) {
      this.errorMessage = this.translate('settings.invalidImageType');
      this.selectedImageFile = null;
      this.registerForm.patchValue({ profile_image: null });
      return;
    }

    this.selectedImageFile = file;
    this.errorMessage = '';
    
    // Compress and resize image before converting to base64
    this.compressImage(file, 800, 0.7).then((compressedBase64: string) => {
      this.profileImagePreview = compressedBase64;
      this.registerForm.patchValue({ profile_image: compressedBase64 });
      console.log('Image compressed. Size:', (compressedBase64.length / 1024).toFixed(2), 'KB');
    }).catch((error) => {
      console.error('Image compression error:', error);
      this.errorMessage = this.translate('settings.imageReadError');
      this.selectedImageFile = null;
      this.registerForm.patchValue({ profile_image: null });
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

  getDefaultImage(): string {
    const role = this.registerForm.get('role')?.value || 'user';
    switch (role) {
      case 'admin': return `https://via.placeholder.com/150?text=AD`;
      case 'doctor': return `https://via.placeholder.com/150?text=DR`;
      case 'patient': return `https://via.placeholder.com/150?text=PT`;
      case 'pharmacist': return `https://via.placeholder.com/150?text=PH`;
      default: return `https://via.placeholder.com/150?text=U`;
    }
  }

  private markFormGroupTouched() {
    Object.keys(this.registerForm.controls).forEach(key => {
      const control = this.registerForm.get(key);
      control?.markAsTouched();
    });
  }
}

