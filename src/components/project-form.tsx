import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function ProjectForm() {
  const [step, setStep] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [complete, setComplete] = useState(false);
  const choices = ["Pool", "Driveway", "Landscape", "Patio", "Outdoor Kitchen", "Pergola", "Complete Outdoor Living", "Other"];

  if (complete) {
    return (
      <div className="grid min-h-[390px] place-items-center border border-border bg-card p-8 text-center">
        <div>
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-accent text-accent-foreground">
            <Check className="size-7" />
          </span>
          <p className="eyebrow mt-8">Project brief received</p>
          <h3 className="display mt-3 text-4xl sm:text-5xl">LET'S BUILD SOMETHING GREAT.</h3>
          <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-muted-foreground">
            This presentation demonstrates the complete intake experience. No information has been saved or sent.
          </p>
          <Button
            onClick={() => {
              setComplete(false);
              setStep(1);
              setSelected([]);
            }}
            variant="outline"
            className="mt-8 h-12 rounded-none px-7 uppercase"
          >
            Start another brief
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="border border-border bg-card">
      <div className="grid grid-cols-4 border-b border-border">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className={`h-1 ${item <= step ? "bg-accent" : "bg-muted"}`} />
        ))}
      </div>
      <div className="p-5 sm:p-8 lg:p-10">
        <div className="mb-9 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Step {step} of 4</p>
            <h3 className="display mt-2 text-3xl sm:text-4xl">
              {step === 1
                ? "WHAT ARE YOU CONSIDERING?"
                : step === 2
                  ? "TELL US ABOUT THE PROPERTY."
                  : step === 3
                    ? "SHAPE THE PROJECT."
                    : "HOW SHOULD WE REACH YOU?"}
            </h3>
          </div>
          <span className="display text-4xl text-border">0{step}</span>
        </div>

        {step === 1 ? (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {choices.map((choice) => {
              const active = selected.includes(choice);
              return (
                <Button
                  key={choice}
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setSelected((items) => (active ? items.filter((item) => item !== choice) : [...items, choice]))
                  }
                  className={`h-20 whitespace-normal rounded-none border-border px-3 text-left text-xs uppercase ${active ? "border-accent bg-accent text-accent-foreground hover:bg-accent/90" : "bg-secondary hover:border-accent"}`}
                >
                  {active ? <Check className="size-4" /> : <span className="size-4 rounded-full border border-muted-foreground" />}
                  {choice}
                </Button>
              );
            })}
          </div>
        ) : step === 2 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input aria-label="Property address" placeholder="PROPERTY ADDRESS" className="h-14 rounded-none bg-secondary px-5" />
            <select aria-label="Property type" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground">
              <option>PROPERTY TYPE</option>
              <option>Single-family home</option>
              <option>Estate</option>
              <option>Commercial</option>
            </select>
            <select aria-label="Construction status" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground sm:col-span-2">
              <option>EXISTING OR NEW CONSTRUCTION?</option>
              <option>Existing property</option>
              <option>New construction</option>
            </select>
          </div>
        ) : step === 3 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <select aria-label="Budget range" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground">
              <option>BUDGET RANGE</option>
              <option>$50K–$100K</option>
              <option>$100K–$250K</option>
              <option>$250K+</option>
            </select>
            <select aria-label="Desired start" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground">
              <option>DESIRED START</option>
              <option>Within 3 months</option>
              <option>3–6 months</option>
              <option>6–12 months</option>
            </select>
            <Textarea aria-label="Project description" placeholder="TELL US ABOUT YOUR VISION" className="min-h-32 rounded-none bg-secondary p-5 sm:col-span-2" />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input aria-label="Name" placeholder="NAME" className="h-14 rounded-none bg-secondary px-5" />
            <Input aria-label="Phone" placeholder="PHONE" type="tel" className="h-14 rounded-none bg-secondary px-5" />
            <Input aria-label="Email" placeholder="EMAIL" type="email" className="h-14 rounded-none bg-secondary px-5" />
            <select aria-label="Preferred contact method" className="h-14 border border-input bg-secondary px-5 text-sm text-muted-foreground">
              <option>PREFERRED CONTACT METHOD</option>
              <option>Phone</option>
              <option>Email</option>
              <option>Text</option>
            </select>
          </div>
        )}

        <div className="mt-8 flex justify-between gap-3">
          <Button type="button" variant="ghost" disabled={step === 1} onClick={() => setStep((value) => Math.max(1, value - 1))} className="h-12 rounded-none uppercase">
            Back
          </Button>
          <Button
            type="button"
            disabled={step === 1 && selected.length === 0}
            onClick={() => (step < 4 ? setStep((value) => value + 1) : setComplete(true))}
            className="h-12 rounded-none bg-accent px-7 text-xs font-bold uppercase text-accent-foreground hover:bg-accent/90"
          >
            {step === 4 ? "Start my project" : "Continue"}
            <ArrowRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
