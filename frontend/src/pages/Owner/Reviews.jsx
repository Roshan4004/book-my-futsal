/**
 * Owner/Reviews.jsx
 * Owner reviews management page: list reviews for their futsal,
 * pin/unpin, reply to reviews, with filtering and sorting.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { FiChevronLeft, FiStar, FiMessageSquare, FiCheck, FiAlertCircle, FiLoader, FiFilter } from 'react-icons/fi';
import { TfiPin2 } from 'react-icons/tfi';
import Layout from '../components/Layout';
import api from '../../services/api';

const fmtDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const Skeleton = ({ className = '' }) => <div className={`animate-pulse bg-gradient-to-r from-gray-100 to-gray-200 rounded-xl ${className}`} />;

const Reviews = () => {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({ total: 0, avg: 0 });

  // Filters
  const [ratingFilter, setRatingFilter] = useState('');
  const [hasReplyFilter, setHasReplyFilter] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [showFilters, setShowFilters] = useState(false);

  // Reply modal
  const [replyingTo, setReplyingTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState(null);

  // Apply filters and sorting
  const applyFiltersAndSort = (allReviews) => {
    let filtered = allReviews;
    
    if (ratingFilter) {
      filtered = filtered.filter(r => r.rating === parseInt(ratingFilter));
    }
    if (hasReplyFilter === 'yes') {
      filtered = filtered.filter(r => r.reply);
    } else if (hasReplyFilter === 'no') {
      filtered = filtered.filter(r => !r.reply);
    }

    if (ordering === 'highest_rating') {
      filtered.sort((a, b) => b.rating - a.rating);
    } else if (ordering === 'lowest_rating') {
      filtered.sort((a, b) => a.rating - b.rating);
    } else if (ordering === 'oldest_first') {
      filtered.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else {
      filtered.sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return b.is_pinned - a.is_pinned;
        return new Date(b.created_at) - new Date(a.created_at);
      });
    }
    
    return filtered;
  };

  // Fetch reviews
  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/slots/reviews/owner/');
      if (res.data?.success) {
        const allReviews = res.data.data.reviews || [];
        const filtered = applyFiltersAndSort(allReviews);
        
        setReviews(filtered);
        setStats({
          total: res.data.data.total || 0,
          avg: res.data.data.average_rating || 0
        });
      }
    } catch (e) {
      setError('Failed to load reviews.');
    }
    setLoading(false);
  }, [ratingFilter, hasReplyFilter, ordering]);

  useEffect(() => { fetchReviews(); }, [fetchReviews]);

  // Toggle pin
  const togglePin = async (reviewId, isPinned) => {
    try {
      await api.patch(`/slots/reviews/owner/${reviewId}/pin/`, { is_pinned: !isPinned });
      setActionMsg({ type: 'success', text: `Review ${!isPinned ? 'pinned' : 'unpinned'}.` });
      // Update reviews and re-apply sorting (pinned items move to top)
      setReviews(prev => {
        const updated = prev.map(r => r.id === reviewId ? { ...r, is_pinned: !isPinned } : r);
        return applyFiltersAndSort(updated);
      });
      setTimeout(() => setActionMsg(null), 3000);
    } catch (e) {
      setActionMsg({ type: 'error', text: 'Failed to update pin status.' });
      setTimeout(() => setActionMsg(null), 3000);
    }
  };

  // Reply
  const handleReply = async () => {
    if (!replyText.trim()) return;
    setReplyLoading(true);
    try {
      const res = await api.post(`/slots/reviews/owner/${replyingTo.id}/reply/`, { reply_text: replyText.trim() });
      setActionMsg({ type: 'success', text: 'Reply added successfully.' });
      // Update reviews with the new reply and re-apply sorting
      if (res.data?.data) {
        setReviews(prev => {
          const updated = prev.map(r => r.id === replyingTo.id ? res.data.data : r);
          return applyFiltersAndSort(updated);
        });
      }
      setReplyingTo(null);
      setReplyText('');
      setTimeout(() => setActionMsg(null), 3000);
    } catch (e) {
      setActionMsg({ type: 'error', text: 'Failed to add reply.' });
      setTimeout(() => setActionMsg(null), 3000);
    }
    setReplyLoading(false);
  };

  return (
    <Layout>
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <button onClick={() => window.history.back()} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition mb-6">
          <FiChevronLeft size={16} />Back
        </button>

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-gray-900 mb-2">Reviews</h1>
          <div className="flex items-center gap-4 text-sm text-gray-600">
            <span className="flex items-center gap-1.5">
              <span className="font-bold text-gray-800">{stats.total}</span> review{stats.total !== 1 ? 's' : ''}
            </span>
            <span className="flex items-center gap-1">
              {[1,2,3,4,5].map(i => <FiStar key={i} size={14} className={i <= Math.floor(stats.avg) ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'} />)}
              <span className="font-bold text-gray-800 ml-1">{stats.avg.toFixed(1)}</span>
            </span>
          </div>
        </div>

        {/* Action Message */}
        {actionMsg && (
          <div className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium mb-6 ${actionMsg.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {actionMsg.type === 'success' ? <FiCheck size={16} /> : <FiAlertCircle size={16} />}
            {actionMsg.text}
          </div>
        )}

        {/* Filters */}
        <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5 mb-6">
          <button onClick={() => setShowFilters(!showFilters)} className="flex items-center gap-2 text-sm font-semibold text-gray-700 hover:text-gray-900">
            <FiFilter size={16} />
            Filters & Sort
          </button>
          {showFilters && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-gray-100">
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">Rating</label>
                <select value={ratingFilter} onChange={e => setRatingFilter(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200">
                  <option value="">All ratings</option>
                  {[5,4,3,2,1].map(r => <option key={r} value={r}>{r} ★</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">Reply Status</label>
                <select value={hasReplyFilter} onChange={e => setHasReplyFilter(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200">
                  <option value="">All</option>
                  <option value="yes">Has reply</option>
                  <option value="no">No reply</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">Sort by</label>
                <select value={ordering} onChange={e => setOrdering(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200">
                  <option value="-created_at">Newest first</option>
                  <option value="oldest_first">Oldest first</option>
                  <option value="highest_rating">Highest rating</option>
                  <option value="lowest_rating">Lowest rating</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Reviews List */}
        {loading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-48" />)}
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-12 text-center">
            <p className="text-gray-500 font-medium">No reviews yet</p>
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map(review => (
              <div key={review.id} className="rounded-2xl bg-white shadow-sm border border-gray-100 p-6 space-y-4">
                {/* Header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-gray-800">{review.customer_name}</h3>
                      {review.is_pinned && <TfiPin2 size={14} className="text-blue-600" />}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <span className="flex items-center gap-1">
                        {[1,2,3,4,5].map(i => <FiStar key={i} size={12} className={i <= review.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'} />)}
                      </span>
                      <span>{fmtDate(review.created_at)}</span>
                      {review.updated_at !== review.created_at && <span className="italic">(edited)</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => togglePin(review.id, review.is_pinned)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 ${
                      review.is_pinned 
                        ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' 
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    <TfiPin2 size={14} />
                    {review.is_pinned ? 'Pinned' : 'Pin'}
                  </button>
                </div>

                {/* Review text */}
                {review.review_text && (
                  <p className="text-gray-700 leading-relaxed">{review.review_text}</p>
                )}

                {/* Owner reply */}
                {review.reply?.reply_text && (
                  <div className="ml-6 pl-4 border-l-4 border-green-400 bg-green-50 rounded-lg p-4">
                    <p className="text-xs font-semibold text-green-700 mb-1">Your reply:</p>
                    <p className="text-sm text-gray-700">{review.reply.reply_text}</p>
                  </div>
                )}

                {/* Reply form or button */}
                {replyingTo?.id === review.id ? (
                  <div className="ml-6 pl-4 border-l-4 border-blue-400 bg-blue-50 rounded-lg p-4 space-y-3">
                    <textarea
                      value={replyText}
                      onChange={e => setReplyText(e.target.value)}
                      placeholder="Write your reply..."
                      rows={3}
                      className="w-full px-3 py-2 rounded-lg border border-blue-200 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-300"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={handleReply}
                        disabled={replyLoading || !replyText.trim()}
                        className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition flex items-center gap-1.5"
                      >
                        {replyLoading ? <FiLoader size={14} className="animate-spin" /> : <FiCheck size={14} />}
                        Post Reply
                      </button>
                      <button
                        onClick={() => { setReplyingTo(null); setReplyText(''); }}
                        className="px-4 py-2 rounded-lg bg-gray-200 text-gray-700 text-sm font-semibold hover:bg-gray-300 transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => { setReplyingTo(review); setReplyText(review.reply?.reply_text || ''); }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200 transition"
                  >
                    <FiMessageSquare size={14} />
                    {review.reply ? 'Edit Reply' : 'Reply'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Reviews;
