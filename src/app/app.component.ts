import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { JadeConfirmComponent } from './core/components/jade-confirm/jade-confirm.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, JadeConfirmComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'appSara-0.1';
}
