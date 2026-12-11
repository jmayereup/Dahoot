import { useState, useEffect, useCallback } from 'react';
import { pb } from '../pb';
import { formatVocabEntries, normalizeVocabEntries } from '../utils/vocabParser';

function extractValidationData(err) {
  return err?.response?.data || err?.data?.data || err?.data || null;
}

function formatPocketBaseError(err, fallback) {
  const fieldErrors = extractValidationData(err);
  if (fieldErrors && typeof fieldErrors === 'object' && !Array.isArray(fieldErrors)) {
    const details = Object.entries(fieldErrors)
      .map(([field, info]) => {
        const msg = typeof info === 'object' && info !== null ? (info.message || info.code) : String(info);
        return msg ? `${field}: ${msg}` : field;
      })
      .filter(Boolean);
    if (details.length > 0) {
      return `${err?.message || fallback} (${details.join('; ')})`;
    }
  }
  return err?.message || fallback;
}

function isOnlyRawTextError(err) {
  const fieldErrors = extractValidationData(err);
  if (!fieldErrors || typeof fieldErrors !== 'object') return false;
  const keys = Object.keys(fieldErrors);
  return keys.length === 1 && keys[0] === 'raw_text';
}

function buildVocabPayload(data, currentUser, userInfo) {
  const entries = normalizeVocabEntries(data.entries);
  if (entries.length === 0) {
    throw new Error('Please add at least one valid vocabulary term.');
  }
  return {
    title: (data.title || '').trim(),
    description: (data.description || '').trim(),
    creator: data.creator || userInfo?.dahoot_username || currentUser?.name || currentUser?.email || 'Teacher',
    language: data.language || 'English',
    translation_language: (data.translation_language || '').trim(),
    cefr_level: data.cefr_level || 'B1',
    subject: data.subject || 'English',
    entries,
    raw_text: data.raw_text || formatVocabEntries(entries)
  };
}

export function useVocabLists(currentUser, userInfo) {
  const [vocabLists, setVocabLists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchVocabLists = useCallback(async () => {
    try {
      const list = await pb.collection('dahoot_vocab_lists').getFullList({
        sort: '-created'
      });
      setVocabLists(list);
      return list;
    } catch (err) {
      console.error('Error fetching vocabulary lists:', err);
      return [];
    }
  }, []);

  useEffect(() => {
    fetchVocabLists();
  }, [fetchVocabLists]);

  const createVocabList = async (data) => {
    setError('');
    setLoading(true);
    try {
      const payload = buildVocabPayload(data, currentUser, userInfo);
      let created;
      try {
        created = await pb.collection('dahoot_vocab_lists').create(payload);
      } catch (err) {
        if (err?.status === 400 && isOnlyRawTextError(err)) {
          created = await pb.collection('dahoot_vocab_lists').create({ ...payload, raw_text: '' });
        } else {
          throw err;
        }
      }
      setVocabLists(prev => [created, ...prev]);
      return created;
    } catch (err) {
      console.error('Error creating vocabulary list:', err?.response || err?.data || err);
      setError(formatPocketBaseError(err, 'Failed to create vocabulary list.'));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateVocabList = async (id, data) => {
    setError('');
    setLoading(true);
    try {
      const payload = buildVocabPayload(data, currentUser, userInfo);
      let updated;
      try {
        updated = await pb.collection('dahoot_vocab_lists').update(id, payload);
      } catch (err) {
        if (err?.status === 400 && isOnlyRawTextError(err)) {
          updated = await pb.collection('dahoot_vocab_lists').update(id, { ...payload, raw_text: '' });
        } else {
          throw err;
        }
      }
      setVocabLists(prev => prev.map(item => (item.id === id ? updated : item)));
      return updated;
    } catch (err) {
      console.error('Error updating vocabulary list:', err?.response || err?.data || err);
      setError(formatPocketBaseError(err, 'Failed to update vocabulary list.'));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const deleteVocabList = async (id) => {
    setError('');
    setLoading(true);
    try {
      await pb.collection('dahoot_vocab_lists').delete(id);
      setVocabLists(prev => prev.filter(item => item.id !== id));
    } catch (err) {
      console.error('Error deleting vocabulary list:', err?.response || err?.data || err);
      setError(formatPocketBaseError(err, 'Failed to delete vocabulary list.'));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const duplicateVocabList = async (sourceList) => {
    if (!sourceList) return null;
    const creator = userInfo?.dahoot_username || currentUser?.name || currentUser?.email || sourceList.creator || 'Teacher';
    return createVocabList({
      title: `${sourceList.title} (Copy)`.slice(0, 100),
      description: sourceList.description || '',
      creator,
      language: sourceList.language || 'English',
      translation_language: sourceList.translation_language || '',
      cefr_level: sourceList.cefr_level || 'B1',
      subject: sourceList.subject || 'English',
      entries: sourceList.entries || [],
      raw_text: sourceList.raw_text || formatVocabEntries(sourceList.entries || [])
    });
  };

  return {
    vocabLists,
    loading,
    error,
    setError,
    fetchVocabLists,
    createVocabList,
    updateVocabList,
    deleteVocabList,
    duplicateVocabList
  };
}
