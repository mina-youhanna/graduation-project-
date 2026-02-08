import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminService, User } from '../../services/admin.service';
import { TranslationService } from '../../services/translation.service';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.css'
})
export class UsersComponent implements OnInit {
  users: User[] = [];
  isLoading = false;
  errorMessage = '';
  successMessage = '';

  constructor(
    private adminService: AdminService,
    public translationService: TranslationService
  ) {}

  ngOnInit() {
    this.loadUsers();
  }

  loadUsers() {
    this.isLoading = true;
    this.adminService.getUsers().subscribe({
      next: (response) => {
        this.isLoading = false;
        this.users = Array.isArray(response) ? response : [];
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = 'Failed to load users';
        console.error('Error loading users:', error);
      }
    });
  }

  makeAdmin(userId: number) {
    if (confirm(this.translate('users.makeAdminConfirm'))) {
      this.adminService.makeAdmin(userId).subscribe({
        next: () => {
          this.successMessage = this.translate('users.makeAdminSuccess');
          this.loadUsers();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('users.loadFailed');
        }
      });
    }
  }

  removeAdmin(userId: number) {
    if (confirm(this.translate('users.removeAdminConfirm'))) {
      this.adminService.removeAdmin(userId).subscribe({
        next: () => {
          this.successMessage = this.translate('users.removeAdminSuccess');
          this.loadUsers();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('users.loadFailed');
        }
      });
    }
  }

  approveUser(userId: number) {
    if (confirm(this.translate('approval.approveConfirm'))) {
      this.adminService.approveUser(userId).subscribe({
        next: () => {
          this.successMessage = this.translate('approval.approveSuccess');
          this.loadUsers();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('approval.approveFailed');
        }
      });
    }
  }

  rejectUser(userId: number) {
    if (confirm(this.translate('approval.rejectConfirm'))) {
      this.adminService.rejectUser(userId).subscribe({
        next: () => {
          this.successMessage = this.translate('approval.rejectSuccess');
          this.loadUsers();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || this.translate('approval.rejectFailed');
        }
      });
    }
  }

  getRoleClass(role: string): string {
    const roleMap: { [key: string]: string } = {
      'admin': 'role-admin',
      'doctor': 'role-doctor',
      'patient': 'role-patient',
      'pharmacist': 'role-pharmacist'
    };
    return roleMap[role] || 'role-default';
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }
}

