import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/useStore';
import {
    Bot, ArrowRight, Loader2, FileText, CheckCircle,
    AlertCircle, Edit2, Save, X, Plus
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { RFP } from '../types';

export default function NewRFP() {
    const navigate = useNavigate();
    const createRFP = useStore((state) => state.createRFP);
    const confirmRFP = useStore((state) => state.confirmRFP);
    const isLoading = useStore((state) => state.isLoading);
    const error = useStore((state) => state.error);
    const draftRFP = useStore((state) => state.draftRFP);
    const setDraftRFP = useStore((state) => state.setDraftRFP);
    const currentRFPId = useStore((state) => state.currentRFPId);
    const duplicateRFP = useStore((state) => state.duplicateRFP);
    const clearDuplicateRFP = useStore((state) => state.clearDuplicateRFP);
    const setCurrentRFPId = useStore((state) => state.setCurrentRFPId);
    const clearError = useStore((state) => state.clearError);

    const [input, setInput] = useState('');
    const [showPreview, setShowPreview] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);

    // Local edit state — mirrors draftRFP but is entirely local
    const [editForm, setEditForm] = useState<Partial<RFP>>({});

    // When a draft arrives from the store, populate the edit form
    useEffect(() => {
        if (draftRFP) {
            setEditForm(draftRFP);
            setShowPreview(true);
        }
    }, [draftRFP]);

    // If already confirmed (currentRFPId set from store), jump to vendors
    useEffect(() => {
        if (currentRFPId && showPreview) {
            navigate('/vendors');
        }
    }, [currentRFPId]);

    // Auto-clear errors after 5 seconds
    useEffect(() => {
        if (error || validationError) {
            const timer = setTimeout(() => {
                if (error) clearError();
                if (validationError) setValidationError(null);
            }, 5000);
            return () => clearTimeout(timer);
        }
    }, [error, validationError, clearError]);

    const handleGenerate = async () => {
        setValidationError(null);
        if (!input.trim()) return;
        setShowPreview(false);
        await createRFP(input);
    };

    /** Update draft only in local state — no API call */
    const handleEditChange = (updates: Partial<RFP>) => {
        setEditForm(prev => ({ ...prev, ...updates }));
    };

    const handleSaveEdit = () => {
        // Persist edited form back to the store draft
        setDraftRFP(editForm);
        setIsEditing(false);
    };

    /** Save the confirmed (possibly edited) draft to DB, then navigate */
    const handleConfirm = async () => {
        setIsConfirming(true);
        await confirmRFP(editForm);
        setIsConfirming(false);
        // Navigation happens via useEffect above once currentRFPId is set
    };

    const handleCreateNew = () => {
        setShowPreview(false);
        setDraftRFP(null);
        setEditForm({});
        setInput('');
    };

    // ─── Preview / Review screen ─────────────────────────────────────────────
    if (showPreview && editForm && editForm.title) {
        return (
            <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    {/* Header */}
                    <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                                <CheckCircle className="w-6 h-6" />
                            </div>
                            <div>
                                <h2 className="text-lg font-semibold text-slate-900">RFP Generated Successfully</h2>
                                <p className="text-sm text-slate-500">Review and edit before confirming. It will be saved when you confirm.</p>
                            </div>
                        </div>
                        <span className="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-medium rounded-full">
                            DRAFT — NOT SAVED YET
                        </span>
                    </div>

                    {/* Error inside preview */}
                    {(error || validationError) && (
                        <div className="mx-6 mt-4 flex items-center gap-2 p-3 text-red-600 bg-red-50 rounded-lg">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <p className="text-sm font-medium">{error || validationError}</p>
                        </div>
                    )}

                    <div className="p-8 space-y-8">
                        {isEditing ? (
                            // ── Edit Mode ────────────────────────────────────
                            <div className="space-y-6">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                                    <input
                                        type="text"
                                        value={editForm.title || ''}
                                        onChange={e => handleEditChange({ title: e.target.value })}
                                        className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                                    <textarea
                                        value={editForm.description || ''}
                                        onChange={e => handleEditChange({ description: e.target.value })}
                                        rows={3}
                                        className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none resize-none"
                                    />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Budget ($)</label>
                                        <input
                                            type="number"
                                            value={editForm.budget || 0}
                                            onChange={e => handleEditChange({ budget: Number(e.target.value) })}
                                            className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Delivery Timeline</label>
                                        <input
                                            type="text"
                                            value={editForm.delivery_timeline || ''}
                                            onChange={e => handleEditChange({ delivery_timeline: e.target.value })}
                                            className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Payment Terms</label>
                                        <input
                                            type="text"
                                            value={editForm.payment_terms || ''}
                                            onChange={e => handleEditChange({ payment_terms: e.target.value })}
                                            className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Warranty</label>
                                        <input
                                            type="text"
                                            value={editForm.warranty || ''}
                                            onChange={e => handleEditChange({ warranty: e.target.value })}
                                            className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                        />
                                    </div>
                                </div>

                                {/* Line Items */}
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-2">Line Items</label>
                                    <div className="space-y-3">
                                        {editForm.items?.map((item, idx) => (
                                            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-start p-3 border rounded-lg bg-slate-50">
                                                <div className="md:col-span-4">
                                                    <label className="block text-xs font-medium text-slate-500 mb-1 md:hidden">Item Name</label>
                                                    <input
                                                        type="text"
                                                        placeholder="Item Name"
                                                        value={item.name}
                                                        onChange={e => {
                                                            const newItems = [...(editForm.items || [])];
                                                            newItems[idx] = { ...item, name: e.target.value };
                                                            handleEditChange({ items: newItems });
                                                        }}
                                                        className="w-full p-2 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                                    />
                                                </div>
                                                <div className="md:col-span-2">
                                                    <label className="block text-xs font-medium text-slate-500 mb-1 md:hidden">Qty</label>
                                                    <input
                                                        type="number"
                                                        placeholder="Qty"
                                                        value={item.quantity ?? ''}
                                                        onChange={e => {
                                                            const newItems = [...(editForm.items || [])];
                                                            newItems[idx] = { ...item, quantity: Number(e.target.value) };
                                                            handleEditChange({ items: newItems });
                                                        }}
                                                        className="w-full p-2 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                                    />
                                                </div>
                                                <div className="md:col-span-5">
                                                    <label className="block text-xs font-medium text-slate-500 mb-1 md:hidden">Specifications</label>
                                                    <input
                                                        type="text"
                                                        placeholder="Specifications"
                                                        value={item.specifications ?? ''}
                                                        onChange={e => {
                                                            const newItems = [...(editForm.items || [])];
                                                            newItems[idx] = { ...item, specifications: e.target.value };
                                                            handleEditChange({ items: newItems });
                                                        }}
                                                        className="w-full p-2 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                                                    />
                                                </div>
                                                <div className="md:col-span-1 pt-1 flex justify-end">
                                                    <button
                                                        onClick={() => {
                                                            const newItems = editForm.items?.filter((_, i) => i !== idx);
                                                            handleEditChange({ items: newItems });
                                                        }}
                                                        className="text-red-400 hover:text-red-600 p-2"
                                                        title="Remove item"
                                                    >
                                                        <X className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                        <button
                                            onClick={() => handleEditChange({
                                                items: [...(editForm.items || []), { name: '', quantity: 1, specifications: '' }]
                                            })}
                                            className="text-sm text-indigo-600 font-medium hover:text-indigo-700 flex items-center gap-1"
                                        >
                                            <Plus className="w-4 h-4" /> Add Item
                                        </button>
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                                    <button onClick={() => setIsEditing(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">
                                        Cancel
                                    </button>
                                    <button onClick={handleSaveEdit} className="px-4 py-2 bg-indigo-600 text-white rounded-lg flex items-center gap-2 hover:bg-indigo-700">
                                        <Save className="w-4 h-4" /> Apply Changes
                                    </button>
                                </div>
                            </div>
                        ) : (
                            // ── Read Mode ────────────────────────────────────
                            <>
                                <div>
                                    <div className="flex justify-between items-start">
                                        <h1 className="text-2xl font-bold text-slate-900 mb-2">{editForm.title}</h1>
                                        <button onClick={() => setIsEditing(true)} className="text-indigo-600 hover:bg-indigo-50 p-2 rounded-full" title="Edit RFP">
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                    {editForm.description && (
                                        <p className="text-sm text-slate-600 mb-3">{editForm.description}</p>
                                    )}
                                    <div className="flex flex-wrap gap-4 text-sm text-slate-500">
                                        {editForm.budget != null && (
                                            <span>Budget: ${editForm.budget.toLocaleString()}</span>
                                        )}
                                        {editForm.delivery_timeline && (
                                            <><span>•</span><span>Timeline: {editForm.delivery_timeline}</span></>
                                        )}
                                    </div>
                                </div>

                                {editForm.items && editForm.items.length > 0 && (
                                    <div className="space-y-4">
                                        <h3 className="font-medium text-slate-900 flex items-center gap-2">
                                            <FileText className="w-4 h-4 text-indigo-500" />
                                            Line Items
                                        </h3>
                                        <div className="border rounded-lg overflow-hidden">
                                            <table className="w-full text-sm text-left">
                                                <thead className="bg-slate-50 text-slate-500 font-medium">
                                                    <tr>
                                                        <th className="px-4 py-3">Item Name</th>
                                                        <th className="px-4 py-3">Qty</th>
                                                        <th className="px-4 py-3">Specifications</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {editForm.items.map((item, idx) => (
                                                        <tr key={idx} className="hover:bg-slate-50/50">
                                                            <td className="px-4 py-3 font-medium text-slate-900">{item.name || '—'}</td>
                                                            <td className="px-4 py-3 text-slate-600">{item.quantity ?? '—'}</td>
                                                            <td className="px-4 py-3 text-slate-500">{item.specifications || '—'}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-6 bg-slate-50 p-6 rounded-xl">
                                    <div>
                                        <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Payment Terms</span>
                                        <p className="mt-1 text-sm font-medium text-slate-700">{editForm.payment_terms || 'N/A'}</p>
                                    </div>
                                    <div>
                                        <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Warranty Required</span>
                                        <p className="mt-1 text-sm font-medium text-slate-700">{editForm.warranty || 'N/A'}</p>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Footer */}
                    {!isEditing && (
                        <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-between items-center gap-3">
                            <button
                                onClick={handleCreateNew}
                                className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-200 rounded-lg transition-colors"
                            >
                                ← Start Over
                            </button>
                            <button
                                onClick={handleConfirm}
                                disabled={isConfirming || isLoading}
                                className={cn(
                                    "px-6 py-2 font-medium rounded-lg transition-colors flex items-center gap-2",
                                    isConfirming || isLoading
                                        ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                                        : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-md"
                                )}
                            >
                                {isConfirming || isLoading ? (
                                    <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                                ) : (
                                    <>Confirm & Select Vendors <ArrowRight className="w-4 h-4" /></>
                                )}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ─── Main Input Screen ───────────────────────────────────────────────────
    return (
        <div className="max-w-2xl mx-auto space-y-8 pt-10">
            <div className="text-center space-y-4">
                <h1 className="text-4xl font-bold text-slate-900 tracking-tight">
                    What do you need to buy?
                </h1>
                <p className="text-lg text-slate-500 max-w-lg mx-auto">
                    Describe your requirements in plain English. Our AI will structure it into a professional RFP automatically.
                </p>
            </div>

            <div className="bg-white p-2 rounded-2xl shadow-xl shadow-indigo-100/50 border border-slate-200">
                <textarea
                    value={input}
                    onChange={(e) => {
                        setInput(e.target.value);
                        if (validationError) setValidationError(null);
                    }}
                    placeholder="E.g., I need 50 high-end laptops for our engineering team, delivered by next month. Budget is around $100k..."
                    className="w-full h-40 p-4 text-lg bg-transparent border-none resize-none focus:ring-0 placeholder:text-slate-300"
                />
                <div className="flex justify-between items-center px-4 pb-2">
                    <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                        <Bot className="w-3 h-3" /> AI-Powered Parsing
                    </span>
                    <button
                        onClick={handleGenerate}
                        disabled={!input.trim() || isLoading}
                        className={cn(
                            "flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold transition-all duration-200",
                            input.trim() && !isLoading
                                ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-200 hover:scale-105"
                                : "bg-slate-100 text-slate-400 cursor-not-allowed"
                        )}
                    >
                        {isLoading ? (
                            <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</>
                        ) : (
                            <>Generate RFP <ArrowRight className="w-5 h-5" /></>
                        )}
                    </button>
                </div>
            </div>

            {(error || validationError) && (
                <div className="flex items-center gap-2 p-4 text-red-600 bg-red-50 rounded-lg animate-in fade-in slide-in-from-top-2">
                    <AlertCircle className="w-5 h-5" />
                    <p className="text-sm font-medium">{error || validationError}</p>
                </div>
            )}

            {/* Duplicate RFP Modal */}
            {duplicateRFP && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start gap-4">
                            <div className="p-3 bg-yellow-100 rounded-full text-yellow-600 flex-shrink-0">
                                <AlertCircle className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-slate-900">Duplicate RFP Detected</h3>
                                <p className="text-slate-500 mt-1 text-sm">
                                    A similar RFP titled <span className="font-medium text-slate-900">"{duplicateRFP.title}"</span> already exists.
                                </p>
                                <div className="mt-2 text-sm text-slate-600 space-y-1 bg-slate-50 p-3 rounded-lg">
                                    <p><span className="font-medium">Items:</span> {duplicateRFP.items.map(i => i.name).slice(0, 2).join(', ')}{duplicateRFP.items.length > 2 ? '...' : ''}</p>
                                    <p><span className="font-medium">Budget:</span> ${duplicateRFP.budget?.toLocaleString()}</p>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button
                                onClick={() => {
                                    clearDuplicateRFP();
                                    createRFP(input, true);
                                }}
                                className="flex-1 px-4 py-2 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors"
                            >
                                Yes, Create New RFP
                            </button>
                            <button
                                onClick={() => {
                                    setCurrentRFPId(duplicateRFP._id);
                                    clearDuplicateRFP();
                                    navigate('/vendors');
                                }}
                                className="flex-1 px-4 py-2 bg-white border border-slate-200 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors"
                            >
                                Use Existing RFP
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Suggestions */}
            <div className="grid grid-cols-3 gap-4 pt-4">
                {['50 Laptops for Engineering', 'Office Furniture Setup', 'Cloud Infrastructure Services'].map((suggestion) => (
                    <button
                        key={suggestion}
                        onClick={() => setInput(suggestion)}
                        className="p-3 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:text-indigo-600 transition-colors text-left"
                    >
                        {suggestion}
                    </button>
                ))}
            </div>
        </div>
    );
}
