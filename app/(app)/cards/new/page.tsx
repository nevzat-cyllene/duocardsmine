import { CloseButton } from "@/components/close-button";
import { NewCardForm } from "@/components/new-card-form";
import { StudyLanguageGateClient } from "@/components/study-language-gate-client";

export default function NewCardPage() {
  return (
    <div className="min-h-screen bg-[#F3F7FB] -mx-3 px-0 pb-6 sm:-mx-4">
      <header className="flex items-center justify-end px-3 pt-2">
        <CloseButton fallbackHref="/" />
      </header>
      <StudyLanguageGateClient>
        <NewCardForm />
      </StudyLanguageGateClient>
    </div>
  );
}
