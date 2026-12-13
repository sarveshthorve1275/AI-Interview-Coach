
import { useEffect, useRef, useState } from 'react';

type User = {
  name: string;
  email: string;
  phone?: string;
  role?: string;
  bio?: string;
  createdAt?: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  onSave: (updatedUser: User) => void;
  interviewsDone: number;
  averageScore: number;
};

export default function ProfileModal({
  isOpen,
  onClose,
  user,
  onSave,
  interviewsDone,
  averageScore,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(user.name || '');
  const [email] = useState(user.email || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [role, setRole] = useState(user.role || 'Software Engineer');
  const [bio, setBio] = useState(user.bio || 'Computer Engineering Student');
  const [photo, setPhoto] = useState(
    localStorage.getItem('profile_photo') || ''
  );

  useEffect(() => {
    if (isOpen) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setRole(user.role || 'Software Engineer');
      setBio(user.bio || 'Computer Engineering Student');
      setPhoto(localStorage.getItem('profile_photo') || '');
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  function handlePhotoChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      alert('Please select an image smaller than 2 MB.');
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const imageUrl = reader.result as string;
      setPhoto(imageUrl);
    };

    reader.readAsDataURL(file);
    event.target.value = '';
  }

  function handleSave() {
    if (!name.trim()) {
      alert('Please enter your name.');
      return;
    }

    const updatedUser: User = {
      ...user,
      name: name.trim(),
      email,
      phone: phone.trim(),
      role: role.trim(),
      bio: bio.trim(),
    };

    try {
      localStorage.setItem('user', JSON.stringify(updatedUser));

      if (photo) {
        localStorage.setItem('profile_photo', photo);
      } else {
        localStorage.removeItem('profile_photo');
      }

      onSave(updatedUser);
      onClose();
    } catch {
      alert('Unable to save profile. The selected photo may be too large.');
    }
  }

  function removePhoto() {
    setPhoto('');
    localStorage.removeItem('profile_photo');
  }

  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      })
    : 'Not available';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl md:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              My Profile
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Manage your personal information
            </p>
          </div>

          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-600 hover:bg-slate-200"
            aria-label="Close profile"
          >
            ×
          </button>
        </div>

        {/* Profile picture */}
        <div className="mt-7 flex flex-col items-center">
          <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-violet-100 bg-violet-100 text-4xl font-bold text-violet-700">
            {photo ? (
              <img
                src={photo}
                alt="Profile"
                className="h-full w-full object-cover"
              />
            ) : (
              name.charAt(0).toUpperCase() || 'U'
            )}
          </div>

          <input
            type="file"
            accept="image/*"
            ref={fileRef}
            className="hidden"
            onChange={handlePhotoChange}
          />

          <button
            onClick={() => fileRef.current?.click()}
            className="mt-3 rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            Change Photo
          </button>

          {photo && (
            <button
              onClick={removePhoto}
              className="mt-2 text-xs font-medium text-rose-600 hover:text-rose-800"
            >
              Remove Photo
            </button>
          )}
        </div>

        {/* Profile statistics */}
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-violet-50 p-4">
            <p className="text-xs text-violet-600">Interviews Done</p>
            <p className="mt-2 text-2xl font-bold text-violet-800">
              {interviewsDone}
            </p>
          </div>

          <div className="rounded-2xl bg-blue-50 p-4">
            <p className="text-xs text-blue-600">Average Score</p>
            <p className="mt-2 text-2xl font-bold text-blue-800">
              {averageScore}%
            </p>
          </div>

          <div className="col-span-2 rounded-2xl bg-emerald-50 p-4 sm:col-span-1">
            <p className="text-xs text-emerald-600">Member Since</p>
            <p className="mt-2 text-sm font-bold text-emerald-800">
              {memberSince}
            </p>
          </div>
        </div>

        {/* Editable details */}
        <div className="mt-7 space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-500">
              Full Name
            </label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              placeholder="Enter your full name"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Email Address
            </label>
            <input
              value={email}
              disabled
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Phone Number
            </label>
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Enter phone number"
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Target Role
            </label>
            <input
              value={role}
              onChange={(event) => setRole(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Bio
            </label>
            <textarea
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              rows={3}
              className="mt-1 w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="mt-7 flex gap-3">
          <button
            onClick={handleSave}
            className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-200 hover:opacity-90"
          >
            Save Changes
          </button>

          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
