import '@fontsource-variable/figtree';
import '@fontsource/sofia-sans-extra-condensed/latin-700.css';
import '@fontsource/sofia-sans-extra-condensed/latin-800.css';
import './styles/base.css';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideNgtRenderer } from 'angular-three/dom';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, { providers: [provideNgtRenderer()] }).catch((error) => console.error(error));
