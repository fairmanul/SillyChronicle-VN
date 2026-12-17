/**
 * Docks SillyTavern's live Quick Reply bar inside the Chronicle composer.
 * The bar is moved, never cloned, so Quick Reply handlers, context menus,
 * drag state and preset-specific buttons keep their original DOM identity.
 */
export class QuickReplyBarDock {
    constructor({ documentRef = globalThis.document, slot, toggle, sendForm, expanded = true, onExpandedChange } = {}) {
        this.document = documentRef;
        this.slot = slot;
        this.toggle = toggle;
        this.sendForm = sendForm || documentRef?.querySelector?.('#send_form') || null;
        this.expanded = Boolean(expanded);
        this.onExpandedChange = onExpandedChange;
        this.placeholder = null;
        this.observer = null;
        this.attached = false;
        this.toggleHandler = () => this.setExpanded(!this.expanded, true);
    }

    attach() {
        if (this.attached || !this.document || !this.slot || !this.toggle) return false;
        this.attached = true;
        this.toggle.addEventListener('click', this.toggleHandler);
        const Observer = this.document.defaultView?.MutationObserver || globalThis.MutationObserver;
        const observationTarget = this.sendForm || this.document.body;
        if (Observer && observationTarget) {
            this.observer = new Observer(() => this.sync());
            this.observer.observe(observationTarget, { childList: true, subtree: true });
        }
        this.setExpanded(this.expanded, false);
        this.sync();
        return true;
    }

    setExpanded(expanded, notify = false) {
        this.expanded = Boolean(expanded);
        if (this.slot) this.slot.hidden = !this.expanded;
        if (this.toggle) {
            this.toggle.setAttribute('aria-expanded', String(this.expanded));
            this.toggle.textContent = this.expanded ? 'Quick replies ▾' : 'Quick replies ▸';
            this.toggle.title = this.expanded ? 'Collapse Quick Replies' : 'Expand Quick Replies';
        }
        if (notify) this.onExpandedChange?.(this.expanded);
    }

    sync() {
        if (!this.attached) return;
        const bar = this.document.getElementById('qr--bar');
        if (!bar) {
            this.slot.hidden = true;
            this.toggle.hidden = true;
            return;
        }

        // Keep an insertion point where ST's Quick Reply ButtonUi expects its
        // bar. On refresh, ButtonUi removes the old node and inserts a new one
        // before #send_form's first element; the observer docks the replacement.
        if (!this.slot.contains(bar)) {
            const parent = bar.parentNode;
            if (parent && !this.placeholder) {
                this.placeholder = this.document.createComment('chronicle-quick-reply-anchor');
                parent.insertBefore(this.placeholder, bar);
            }
            this.slot.append(bar);
        }

        this.toggle.hidden = false;
        this.slot.hidden = !this.expanded;
        this.toggle.setAttribute('aria-expanded', String(this.expanded));
        this.toggle.textContent = this.expanded ? 'Quick replies ▾' : 'Quick replies ▸';
        this.toggle.title = this.expanded ? 'Collapse Quick Replies' : 'Expand Quick Replies';
    }

    restore() {
        if (!this.attached) return;
        this.observer?.disconnect();
        this.observer = null;
        this.toggle.removeEventListener('click', this.toggleHandler);
        const bar = this.document.getElementById('qr--bar');
        if (bar && this.slot.contains(bar)) {
            if (this.placeholder?.parentNode) {
                this.placeholder.parentNode.insertBefore(bar, this.placeholder);
            } else if (this.sendForm) {
                this.sendForm.prepend(bar);
            }
        }
        this.placeholder?.remove();
        this.placeholder = null;
        this.toggle.hidden = false;
        this.slot.hidden = false;
        this.attached = false;
    }
}
