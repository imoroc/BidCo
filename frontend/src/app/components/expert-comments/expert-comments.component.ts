import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, Output, EventEmitter, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthExpertService } from '../../services/auth.expert.service';
import { ComentarioResponseDTO } from '../../services/comment.service';

@Component({
  selector: 'app-expert-comments',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [CurrencyPipe],
  templateUrl: './expert-comments.component.html',
  styleUrls: ['./expert-comments.component.css']
})
export class ExpertCommentsComponent {
    @Input({ required: true }) comment!: ComentarioResponseDTO;
    @Output() editClicked = new EventEmitter<ComentarioResponseDTO>();

    /** null si no hay sesión de experto: solo el autor puede editar su valoración. */
    readonly experto = toSignal(inject(AuthExpertService).currentUser$, { initialValue: null });

    onEdit() {
        this.editClicked.emit(this.comment);
    }
}
