import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../services/translation.service';
import { AdminService } from '../../services/admin.service';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css'
})
export class ReportsComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('patientsChart') patientsChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('doctorsChart') doctorsChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('drugsChart') drugsChartRef!: ElementRef<HTMLCanvasElement>;
  
  isLoading = false;
  errorMessage: string | null = null;
  
  stats = {
    drugs: {
      total: 0,
      available: 0,
      outOfStock: 0,
      lowStock: 0
    },
    users: {
      totalPatients: 0,
      totalDoctors: 0,
      totalPharmacists: 0
    },
    appointments: {
      total: 0,
      completed: 0,
      pending: 0
    }
  };

  private charts: Chart[] = [];

  constructor(
    public translationService: TranslationService,
    private adminService: AdminService
  ) {}

  ngOnInit() {
    this.loadReportsData();
  }

  ngAfterViewInit() {
    // Charts will be initialized after data is loaded
  }

  ngOnDestroy() {
    // Destroy all charts to prevent memory leaks
    this.charts.forEach(chart => chart.destroy());
  }

  loadReportsData() {
    this.isLoading = true;
    this.errorMessage = null;

    this.adminService.getReportsStats().subscribe({
      next: (response) => {
        this.stats = response;
        this.isLoading = false;
        // Initialize charts after data is loaded
        setTimeout(() => {
          this.initCharts();
        }, 100);
      },
      error: (error) => {
        console.error('Error loading reports data:', error);
        this.errorMessage = this.translate('reports.loadError');
        this.isLoading = false;
      }
    });
  }

  initCharts() {
    // Destroy existing charts
    this.charts.forEach(chart => chart.destroy());
    this.charts = [];

    // Patients Chart (Bar Chart)
    if (this.patientsChartRef) {
      const ctx = this.patientsChartRef.nativeElement.getContext('2d');
      if (ctx) {
        const config: ChartConfiguration = {
          type: 'bar',
          data: {
            labels: [this.translate('reports.totalPatients')],
            datasets: [{
              label: this.translate('reports.patients'),
              data: [this.stats.users.totalPatients],
              backgroundColor: 'rgba(54, 162, 235, 0.6)',
              borderColor: 'rgba(54, 162, 235, 1)',
              borderWidth: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                display: true,
                position: 'top'
              },
              title: {
                display: true,
                text: this.translate('reports.patientsChartTitle')
              }
            },
            scales: {
              y: {
                beginAtZero: true
              }
            }
          }
        };
        const chart = new Chart(ctx, config);
        this.charts.push(chart);
      }
    }

    // Doctors Chart (Bar Chart)
    if (this.doctorsChartRef) {
      const ctx = this.doctorsChartRef.nativeElement.getContext('2d');
      if (ctx) {
        const config: ChartConfiguration = {
          type: 'bar',
          data: {
            labels: [this.translate('reports.totalDoctors')],
            datasets: [{
              label: this.translate('reports.doctors'),
              data: [this.stats.users.totalDoctors],
              backgroundColor: 'rgba(75, 192, 192, 0.6)',
              borderColor: 'rgba(75, 192, 192, 1)',
              borderWidth: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                display: true,
                position: 'top'
              },
              title: {
                display: true,
                text: this.translate('reports.doctorsChartTitle')
              }
            },
            scales: {
              y: {
                beginAtZero: true
              }
            }
          }
        };
        const chart = new Chart(ctx, config);
        this.charts.push(chart);
      }
    }

    // Drugs Chart (Doughnut Chart)
    if (this.drugsChartRef) {
      const ctx = this.drugsChartRef.nativeElement.getContext('2d');
      if (ctx) {
        const config: ChartConfiguration = {
          type: 'doughnut',
          data: {
            labels: [
              this.translate('reports.availableDrugs'),
              this.translate('reports.outOfStockDrugs'),
              this.translate('reports.lowStockDrugs')
            ],
            datasets: [{
              data: [
                this.stats.drugs.available,
                this.stats.drugs.outOfStock,
                this.stats.drugs.lowStock
              ],
              backgroundColor: [
                'rgba(75, 192, 192, 0.6)',
                'rgba(255, 99, 132, 0.6)',
                'rgba(255, 206, 86, 0.6)'
              ],
              borderColor: [
                'rgba(75, 192, 192, 1)',
                'rgba(255, 99, 132, 1)',
                'rgba(255, 206, 86, 1)'
              ],
              borderWidth: 2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                display: true,
                position: 'bottom'
              },
              title: {
                display: true,
                text: this.translate('reports.drugsChartTitle')
              }
            }
          }
        };
        const chart = new Chart(ctx, config);
        this.charts.push(chart);
      }
    }
  }

  translate(key: string): string {
    return this.translationService.translate(key);
  }
}
