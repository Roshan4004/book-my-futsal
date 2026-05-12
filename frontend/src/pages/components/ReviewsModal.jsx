/**
 * ReviewsModal.jsx
 * Modal overlay showing all reviews for a futsal in user view.
 * Includes filters by rating and reply status, plus sorting options.
 */
import React, { useState, useMemo } from 'react';
import { FiX, FiStar, FiFilter } from 'react-icons/fi';
import { TfiPin2 } from 'react-icons/tfi';

const fmtDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const ReviewsModal = ({ isOpen, onClose, reviews, currentUserId, futsalName }) => {
  const [showFilters, setShowFilters] = useState(false);
  const [ratingFilter, setRatingFilter] = useState('');
  const [hasReplyFilter, setHasReplyFilter] = useState('');
  const [ordering, setOrdering] = useState('-created_at');

  // Apply filters and sorting
  const filtered = useMemo(() => {
    let result = [...reviews];
    
    // Apply rating filter
    if (ratingFilter) {
      result = result.filter(r => r.rating === parseInt(ratingFilter));
    }
    
    // Apply reply status filter
    if (hasReplyFilter === 'yes') {
      result = result.filter(r => r.reply);
    } else if (hasReplyFilter === 'no') {
      result = result.filter(r => !r.reply);
    }
    
    // Apply sorting
    if (ordering === 'highest_rating') {
      result.sort((a, b) => b.rating - a.rating);
    } else if (ordering === 'lowest_rating') {
      result.sort((a, b) => a.rating - b.rating);
    } else if (ordering === 'oldest_first') {
      result.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else {
      // Default: pinned first, then your review, then newest
      result.sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return b.is_pinned - a.is_pinned;
        if (String(a.customer_id) === String(currentUserId)) return -1;
        if (String(b.customer_id) === String(currentUserId)) return 1;
        return new Date(b.created_at) - new Date(a.created_at);
      });
    }
    
    return result;
  }, [reviews, ratingFilter, hasReplyFilter, ordering, currentUserId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-lg border border-gray-200 w-full max-w-2xl max-h-[70vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <h2 className="text-lg font-bold text-gray-900">All Reviews • {futsalName}</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition">
            <FiX size={20} className="text-gray-500" />
          </button>
        </div>

        {/* Filters Section */}
        <div className="px-6 py-3 border-b border-gray-100 shrink-0">
          <button onClick={() => setShowFilters(!showFilters)} className="flex items-center gap-2 text-sm font-semibold text-gray-700 hover:text-gray-900">
            <FiFilter size={14} />
            Filters & Sort
          </button>
          {showFilters && (
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Rating</label>
                <select value={ratingFilter} onChange={e => setRatingFilter(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-200">
                  <option value="">All ratings</option>
                  {[5,4,3,2,1].map(r => <option key={r} value={r}>{r} ★</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Reply Status</label>
                <select value={hasReplyFilter} onChange={e => setHasReplyFilter(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-200">
                  <option value="">All</option>
                  <option value="yes">Has reply</option>
                  <option value="no">No reply</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1 block">Sort by</label>
                <select value={ordering} onChange={e => setOrdering(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-200">
                  <option value="-created_at">Newest first</option>
                  <option value="oldest_first">Oldest first</option>
                  <option value="highest_rating">Highest rating</option>
                  <option value="lowest_rating">Lowest rating</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 px-6 py-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <p className="text-sm">No reviews match your filters</p>
            </div>
          ) : (
            filtered.map((review) => {
              const isYours = String(review.customer_id) === String(currentUserId);
              return (
                <div
                  key={review.id}
                  className={`rounded-xl p-4 border transition ${
                    isYours
                      ? 'bg-indigo-50 border-indigo-200'
                      : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-semibold text-sm text-gray-800">{review.customer_name}</span>
                        {isYours && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-200 text-indigo-700">Your review</span>}
                        {review.is_pinned && <TfiPin2 size={12} className="text-blue-600" />}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <span className="flex items-center gap-0.5">
                          {[1,2,3,4,5].map(i => (
                            <FiStar key={i} size={10} className={i <= review.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'} />
                          ))}
                        </span>
                        <span>{fmtDate(review.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Review text */}
                  {review.review_text && (
                    <p className="text-sm text-gray-700 mb-2 leading-relaxed">{review.review_text}</p>
                  )}

                  {/* Owner reply */}
                  {review.reply?.reply_text && (
                    <div className="ml-3 pl-3 border-l-4 border-green-400 bg-green-50 rounded p-2.5 mt-2">
                      <p className="text-[10px] font-bold text-green-700 mb-0.5">Owner's reply:</p>
                      <p className="text-xs text-gray-700">{review.reply.reply_text}</p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default ReviewsModal;
