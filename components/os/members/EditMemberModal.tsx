"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, X } from "lucide-react";
import { updateMemberProfileAction } from "@/app/actions/members";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-os-line bg-os-surface-inset px-3 text-[13px] text-os-text focus:border-os-accent focus:outline-none";

export default function EditMemberModal({
  member,
}: {
  member: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    gender: string | null;
    dob: string | null;
    source: string | null;
    trainingType: string;
    occupation: string;
    address: string;
    emergencyName: string;
    emergencyPhone: string;
    emergencyRelation: string;
    conditions: string;
    injuries: string;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone ?? "");
  const [email, setEmail] = useState(member.email ?? "");
  const [gender, setGender] = useState(member.gender ?? "");
  const [dob, setDob] = useState(member.dob ?? "");
  const [source, setSource] = useState(member.source ?? "");
  const [trainingType, setTrainingType] = useState(member.trainingType);
  const [occupation, setOccupation] = useState(member.occupation);
  const [address, setAddress] = useState(member.address);
  const [emergencyName, setEmergencyName] = useState(member.emergencyName);
  const [emergencyPhone, setEmergencyPhone] = useState(member.emergencyPhone);
  const [emergencyRelation, setEmergencyRelation] = useState(member.emergencyRelation);
  const [conditions, setConditions] = useState(member.conditions);
  const [injuries, setInjuries] = useState(member.injuries);

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await updateMemberProfileAction(member.id, {
        name,
        phone,
        email,
        gender: (gender as "male" | "female" | "other" | "") || "",
        dob,
        source,
        trainingType,
        occupation,
        address,
        emergencyName,
        emergencyPhone,
        emergencyRelation,
        conditions,
        injuries,
      });
      if (!res.ok) {
        setError(res.error ?? "Update failed");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-white/80 transition hover:border-[#0a8cff]/40 hover:text-white"
      >
        <Pencil className="h-3.5 w-3.5" /> Edit profile
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => !pending && setOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-os-line bg-os-surface p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-os-line pb-3">
              <h2 className="text-[15px] font-semibold text-os-text">Edit member profile</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-os-muted hover:bg-os-surface-inset hover:text-os-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={onSave} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="edit-name">Full name</Label>
                  <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div>
                  <Label htmlFor="edit-phone">Phone</Label>
                  <Input id="edit-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="edit-email">Email</Label>
                  <Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="edit-gender">Gender</Label>
                  <select id="edit-gender" className={SELECT_CLASS} value={gender} onChange={(e) => setGender(e.target.value)}>
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="edit-dob">Date of birth</Label>
                  <Input id="edit-dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="edit-source">Source</Label>
                  <select id="edit-source" className={SELECT_CLASS} value={source} onChange={(e) => setSource(e.target.value)}>
                    <option value="">Walk-in</option>
                    <option value="instagram">Instagram</option>
                    <option value="referral">Referral</option>
                    <option value="google">Google</option>
                    <option value="website">Website</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="edit-training">Training type</Label>
                  <select id="edit-training" className={SELECT_CLASS} value={trainingType} onChange={(e) => setTrainingType(e.target.value)}>
                    <option value="General training">General training</option>
                    <option value="Personal training">Personal training</option>
                    <option value="Strength & Conditioning">Strength &amp; Conditioning</option>
                    <option value="Weight loss">Weight loss</option>
                    <option value="Cardio & Fitness">Cardio &amp; Fitness</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="edit-occ">Occupation</Label>
                  <Input id="edit-occ" value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="Student, Business…" />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="edit-addr">Address</Label>
                  <Input id="edit-addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Area / City" />
                </div>
              </div>

              <div className="border-t border-os-line pt-3">
                <p className="mb-2 text-[11px] font-semibold tracking-wider text-os-muted uppercase">Emergency contact</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="edit-em-name">Name</Label>
                    <Input id="edit-em-name" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="edit-em-phone">Phone</Label>
                    <Input id="edit-em-phone" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="edit-em-rel">Relation</Label>
                    <Input id="edit-em-rel" value={emergencyRelation} onChange={(e) => setEmergencyRelation(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="border-t border-os-line pt-3">
                <p className="mb-2 text-[11px] font-semibold tracking-wider text-os-muted uppercase">Health flags</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="edit-cond">Medical conditions</Label>
                    <Input id="edit-cond" value={conditions} onChange={(e) => setConditions(e.target.value)} />
                  </div>
                  <div>
                    <Label htmlFor="edit-inj">Injuries</Label>
                    <Input id="edit-inj" value={injuries} onChange={(e) => setInjuries(e.target.value)} />
                  </div>
                </div>
              </div>

              {error && (
                <p className="rounded-lg border border-os-danger/30 bg-os-danger/10 px-3 py-2 text-xs text-os-danger">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-os-line pt-3">
                <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Save changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
