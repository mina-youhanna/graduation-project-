import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DrugsService, Drug } from '../../services/drugs.service';
import { TranslationService } from '../../services/translation.service';

@Component({
  selector: 'app-drugs',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './drugs.component.html',
  styleUrl: './drugs.component.css'
})
export class DrugsComponent implements OnInit {
  drugForm: FormGroup;
  drugs: Drug[] = [];
  isLoading = false;
  isSubmitting = false;
  errorMessage = '';
  successMessage = '';
  selectedDrug: Drug | null = null;
  showForm = false;
  showAddStockForm = false;
  selectedDrugForStock: Drug | null = null;
  addStockForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private drugsService: DrugsService,
    public translationService: TranslationService
  ) {
    this.drugForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      stock: ['', [Validators.required, Validators.min(0)]],
      description: ['']
    });

    this.addStockForm = this.fb.group({
      add_stock: ['', [Validators.required, Validators.min(1)]]
    });
  }

  ngOnInit() {
    this.loadDrugs();
  }

  loadDrugs() {
    this.isLoading = true;
    this.drugsService.getDrugs().subscribe({
      next: (response) => {
        this.isLoading = false;
        this.drugs = Array.isArray(response) ? response : [];
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage = 'Failed to load drugs';
        console.error('Error loading drugs:', error);
      }
    });
  }

  onSubmit() {
    if (this.drugForm.valid) {
      this.isSubmitting = true;
      this.errorMessage = '';
      this.successMessage = '';

      const formData = this.drugForm.value;

      if (this.selectedDrug?.id) {
        // Update existing drug
        this.drugsService.updateDrug(this.selectedDrug.id, formData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = 'Drug updated successfully';
            this.resetForm();
            this.loadDrugs();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            this.errorMessage = error.error?.message || 'Failed to update drug';
          }
        });
      } else {
        // Create new drug
        this.drugsService.createDrug(formData).subscribe({
          next: (response) => {
            this.isSubmitting = false;
            this.successMessage = 'Drug created successfully';
            this.resetForm();
            this.loadDrugs();
            setTimeout(() => this.successMessage = '', 3000);
          },
          error: (error) => {
            this.isSubmitting = false;
            this.errorMessage = error.error?.message || 'Failed to create drug';
          }
        });
      }
    } else {
      this.markFormGroupTouched();
    }
  }

  onAddStock() {
    if (this.addStockForm.valid && this.selectedDrugForStock?.id) {
      this.isSubmitting = true;
      this.drugsService.updateDrug(this.selectedDrugForStock.id, {
        add_stock: parseInt(this.addStockForm.value.add_stock)
      }).subscribe({
        next: (response) => {
          this.isSubmitting = false;
          this.successMessage = `Stock added successfully. ${response.stock_added || this.addStockForm.value.add_stock} units added.`;
          this.showAddStockForm = false;
          this.selectedDrugForStock = null;
          this.addStockForm.reset();
          this.loadDrugs();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.isSubmitting = false;
          this.errorMessage = error.error?.message || 'Failed to add stock';
        }
      });
    }
  }

  editDrug(drug: Drug) {
    this.selectedDrug = drug;
    this.drugForm.patchValue({
      name: drug.name,
      stock: drug.stock,
      description: drug.description || ''
    });
    this.showForm = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  openAddStockForm(drug: Drug) {
    this.selectedDrugForStock = drug;
    this.showAddStockForm = true;
    this.addStockForm.reset();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  deleteDrug(id: number) {
    if (confirm('Are you sure you want to delete this drug?')) {
      this.drugsService.deleteDrug(id).subscribe({
        next: () => {
          this.successMessage = 'Drug deleted successfully';
          this.loadDrugs();
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          this.errorMessage = error.error?.message || 'Failed to delete drug';
        }
      });
    }
  }

  resetForm() {
    this.drugForm.reset();
    this.selectedDrug = null;
    this.showForm = false;
  }

  resetAddStockForm() {
    this.addStockForm.reset();
    this.selectedDrugForStock = null;
    this.showAddStockForm = false;
  }

  toggleForm() {
    this.showForm = !this.showForm;
    if (!this.showForm) {
      this.resetForm();
    }
  }

  getStockClass(stock: number): string {
    if (stock === 0) return 'stock-out';
    if (stock < 10) return 'stock-low';
    return 'stock-ok';
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }

  private markFormGroupTouched() {
    Object.keys(this.drugForm.controls).forEach(key => {
      const control = this.drugForm.get(key);
      control?.markAsTouched();
    });
  }
}

