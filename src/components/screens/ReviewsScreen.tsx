import React, { useMemo, useState } from 'react';
import { Camera, Check, Search, Star, Trash2, X } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import type { ReviewItem } from '../../types/school';
import { DEMO_REVIEWER_AVATARS } from '../../utils/schoolData';
import { resolveAssetUrl } from '../../utils/assetUrl';
import {
  Button,
  Card,
  FieldLabel,
  Input,
  ScreenHeader,
  Select,
  Textarea,
} from '../ui/Primitives';

const getInitials = (fullName: string) =>
  fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';

interface ReviewerAvatarProps {
  name: string;
  src?: string;
}

const ReviewerAvatar: React.FC<ReviewerAvatarProps> = ({ name, src }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = src ? resolveAssetUrl(src) : '';
  const showImage = Boolean(resolvedSrc) && failedSrc !== resolvedSrc;

  if (showImage) {
    return (
      <img
        src={resolvedSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(resolvedSrc)}
        className="w-12 h-12 rounded-full object-cover object-top border-2 border-[var(--border-color)] shadow-xs shrink-0 bg-[var(--bg-subtle)]"
      />
    );
  }

  return (
    <div
      aria-label={name}
      className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 border border-[var(--border-color)] bg-[var(--accent-soft)] text-[var(--accent)]"
    >
      {getInitials(name)}
    </div>
  );
};

export const ReviewsScreen: React.FC = () => {
  const { db, t, currentUser, submitReview, moderateReview, deleteReview, requestConfirm, addToast } = useSchool();
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState('all');

  const [name, setName] = useState('');
  const [role, setRole] = useState<ReviewItem['role']>('Parent / Guardian');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string>('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.reviews.filter((r) => {
      if (currentUser.role !== 'admin' && !r.approved) return false;
      if (ratingFilter !== 'all' && r.rating !== Number(ratingFilter)) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.comment.toLowerCase().includes(q) || r.role.toLowerCase().includes(q);
    });
  }, [db.reviews, currentUser.role, search, ratingFilter]);

  const avgRating = useMemo(() => {
    const approved = db.reviews.filter((r) => r.approved);
    if (!approved.length) return '0.0';
    return (approved.reduce((s, r) => s + r.rating, 0) / approved.length).toFixed(1);
  }, [db.reviews]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast('Please select a valid image file for your profile photo.', 'error');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      addToast('Profile photo must be smaller than 1.5 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAvatarUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !comment.trim()) return;
    submitReview({
      name: name.trim(),
      role,
      rating,
      comment: comment.trim(),
      avatarUrl: avatarUrl || undefined,
    });
    setName('');
    setComment('');
    setRating(5);
    setAvatarUrl('');
  };

  return (
    <div className="space-y-5">
      <ScreenHeader
        title={t.reviews.title}
        subtitle={`${t.reviews.subtitle} · Average Rating: ${avgRating} / 5`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 h-fit">
          <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1">Submit Feedback</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Please avoid sharing personal phone numbers or student IDs in public reviews.
          </p>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <FieldLabel label="Profile Photo (Optional)" />
              <div className="flex items-center gap-3">
                <ReviewerAvatar name={name || 'You'} src={avatarUrl || undefined} />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border theme-border text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Upload Photo</span>
                    <input type="file" accept="image/*" onChange={handleAvatarChange} className="sr-only" />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl('')}
                      className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
            <div>
              <FieldLabel label="Your Name" required />
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ayesha's Parent" required />
            </div>
            <div>
              <FieldLabel label="Role" />
              <Select value={role} onChange={(e) => setRole(e.target.value as ReviewItem['role'])}>
                <option value="Parent / Guardian">Parent / Guardian</option>
                <option value="Alumni">Alumni</option>
                <option value="Community Member">Community Member</option>
                <option value="Teacher">Teacher</option>
              </Select>
            </div>
            <div>
              <FieldLabel label="Rating" />
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    aria-label={`Rate ${num} stars`}
                    onClick={() => setRating(num)}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        num <= rating ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-muted)]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <FieldLabel label="Feedback Comment" required />
              <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share your experience..." required />
            </div>
            <Button type="submit" variant="primary" className="w-full">Submit Review</Button>
          </form>
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute top-3 start-3 text-[var(--text-muted)]" />
              <Input className="ps-9" placeholder="Search testimonials..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select aria-label="Filter by star rating" className="sm:max-w-[160px]" value={ratingFilter} onChange={(e) => setRatingFilter(e.target.value)}>
              <option value="all">All Ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
            </Select>
          </Card>

          <div className="space-y-3">
            {filtered.map((rev) => {
              const dpUrl = rev.avatarUrl || DEMO_REVIEWER_AVATARS[rev.id];
              return (
                <Card key={rev.id} className="p-4">
                  <div className="flex items-start gap-3.5">
                    <ReviewerAvatar name={rev.name} src={dpUrl} />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] text-sm">
                            {rev.name}{' '}
                            <span className="text-xs font-normal text-[var(--text-muted)]">
                              · {rev.role} · {rev.date}
                            </span>
                          </div>
                          <div className="flex items-center flex-wrap gap-0.5 mt-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-[var(--border-color)]'
                                }`}
                              />
                            ))}
                            {rev.isDemo && <span className="ms-2 text-[10px] text-[var(--text-muted)]">Demo testimonial</span>}
                            {!rev.approved && <span className="ms-2 text-[10px] font-medium text-amber-600">Pending Approval</span>}
                          </div>
                        </div>
                        {currentUser.role === 'admin' && (
                          <div className="flex items-center gap-1 shrink-0">
                            {!rev.approved && (
                              <Button size="sm" variant="primary" onClick={() => moderateReview(rev.id, true)}>
                                <Check className="w-3.5 h-3.5" />
                                Approve
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Delete review by ${rev.name}`}
                              onClick={() =>
                                requestConfirm({
                                  title: 'Delete Review',
                                  message: `Remove feedback from ${rev.name}?`,
                                  danger: true,
                                  confirmLabel: 'Delete',
                                  onConfirm: () => deleteReview(rev.id),
                                })
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                            </Button>
                          </div>
                        )}
                      </div>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{rev.comment}</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
