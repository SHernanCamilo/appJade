import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { JadeConfirmComponent } from './core/components/jade-confirm/jade-confirm.component';
import { SessionAvisoComponent } from './core/components/session-aviso/session-aviso.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, JadeConfirmComponent, SessionAvisoComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'appSara-0.1';
}
