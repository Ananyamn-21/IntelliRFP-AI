import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { useNavigate } from 'react-router-dom';
import { Mail, ArrowLeft, BarChart2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';
import type { VendorResponse } from '../types';

/** Safely coerce any value to a displayable string */
function safeString(val: unknown, fallback = '—'): string {
    if (val == null) return fallback;
    if (typeof val === 'string') return val || fallback;
    if (typeof val === 'number') return String(val);
    try { return JSON.stringify(val); } catch { return fallback; }
}

export default function Inbox() {
    const responses = useStore((state) => state.responses);
    const fetchAllProposals = useStore((state) => state.fetchAllProposals);
    const isLoading = useStore((state) => state.isLoading);
    const navigate = useNavigate();

    const [selectedProposal, setSelectedProposal] = useState<VendorResponse | null>(null);

    useEffect(() => {
        fetchAllProposals();
    }, [fetchAllProposals]);

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] text-slate-400">
                <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-4" />
                <p>Loading responses...</p>
            </div>
        );
    }

    if (selectedProposal) {
        const vendor = selectedProposal.vendorId;
        return (
            <div className="h-[calc(100vh-120px)] flex flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden animate-in fade-in slide-in-from-right-4">
                {/* Top bar */}
                <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <button
                        onClick={() => setSelectedProposal(null)}
                        className="flex items-center gap-2 text-slate-600 hover:text-indigo-600 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" /> Back to Inbox
                    </button>
                    <div className="text-sm text-slate-500">
                        Received: {selectedProposal.createdAt
                            ? format(new Date(selectedProposal.createdAt), 'MMM d, yyyy h:mm a')
                            : 'N/A'}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-8">
                    <div className="max-w-4xl mx-auto space-y-8">
                        {/* Vendor Details */}
                        <div className="flex items-start gap-6 p-6 bg-slate-50 rounded-xl border border-slate-100">
                            <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-2xl flex-shrink-0">
                                {vendor.name?.charAt(0) ?? '?'}
                            </div>
                            <div className="flex-1 grid grid-cols-2 gap-4">
                                <div>
                                    <h1 className="text-2xl font-bold text-slate-900">{vendor.name}</h1>
                                    <p className="text-slate-500 flex items-center gap-2 mt-1">
                                        <Mail className="w-4 h-4" /> {vendor.email}
                                    </p>
                                </div>
                                <div className="text-right space-y-1">
                                    <p className="text-slate-900 font-medium">{vendor.contact_person || 'N/A'}</p>
                                    <p className="text-slate-500">{vendor.phone || 'N/A'}</p>
                                </div>
                            </div>
                        </div>

                        {/* Key Terms */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {[
                                { label: 'Total Price', value: selectedProposal.price != null ? `₹ ${selectedProposal.price.toLocaleString()}` : 'N/A' },
                                { label: 'Delivery', value: safeString(selectedProposal.delivery) },
                                { label: 'Warranty', value: safeString(selectedProposal.warranty) },
                                { label: 'Payment Terms', value: safeString(selectedProposal.payment_terms || selectedProposal.terms) },
                            ].map(({ label, value }) => (
                                <div key={label} className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
                                    <span className="text-xs font-medium text-slate-400 uppercase">{label}</span>
                                    <p className="text-lg font-bold text-slate-900 mt-1">{value}</p>
                                </div>
                            ))}
                        </div>

                        {/* Items Table */}
                        {selectedProposal.items && selectedProposal.items.length > 0 && (
                            <div className="space-y-4">
                                <h3 className="font-bold text-slate-900 text-lg">Quoted Items</h3>
                                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                    <table className="w-full text-left">
                                        <thead className="bg-slate-50 border-b border-slate-200">
                                            <tr>
                                                <th className="p-4 font-semibold text-slate-600">Item Name</th>
                                                <th className="p-4 font-semibold text-slate-600 text-right">Qty</th>
                                                <th className="p-4 font-semibold text-slate-600 text-right">Unit Price</th>
                                                <th className="p-4 font-semibold text-slate-600 text-right">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {selectedProposal.items.map((item, idx) => (
                                                <tr key={item._id || idx}>
                                                    <td className="p-4 text-slate-900 font-medium">{item.name}</td>
                                                    <td className="p-4 text-slate-600 text-right">{item.quantity ?? '—'}</td>
                                                    <td className="p-4 text-slate-600 text-right">
                                                        {item.price != null ? `₹ ${item.price.toLocaleString()}` : '—'}
                                                    </td>
                                                    <td className="p-4 text-slate-900 font-bold text-right">
                                                        {item.price != null && item.quantity != null
                                                            ? `₹ ${(item.quantity * item.price).toLocaleString()}`
                                                            : '—'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* Original Email */}
                        <div className="space-y-4 pt-4 border-t border-slate-100">
                            <h3 className="font-bold text-slate-900 text-lg">Original Email Content</h3>
                            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 text-sm text-slate-600 font-mono whitespace-pre-wrap leading-relaxed">
                                {selectedProposal.raw_email?.bodyText || "No email body content available."}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const handleCompare = () => {
        navigate('/dashboard');
    };

    // Sort responses by newest first (defensive — backend already does this)
    const sortedResponses = [...responses].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-slate-900">Inbox</h2>
                    <p className="text-slate-500">Manage and compare vendor proposals.</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={handleCompare}
                        disabled={responses.length < 2}
                        className={cn(
                            "flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors",
                            responses.length >= 2
                                ? "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm"
                                : "bg-slate-100 text-slate-400 cursor-not-allowed"
                        )}
                    >
                        <BarChart2 className="w-4 h-4" />
                        Compare Proposals
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="divide-y divide-slate-100">
                    {sortedResponses.length === 0 ? (
                        <div className="p-12 text-center text-slate-500">
                            <Mail className="w-12 h-12 mx-auto mb-3 opacity-20" />
                            <p className="font-medium">No proposals received yet.</p>
                            <p className="text-sm mt-1 text-slate-400">Vendor replies will appear here automatically.</p>
                        </div>
                    ) : (
                        sortedResponses.map((response) => {
                            const notesPreview = safeString(response.notes, '');
                            return (
                                <div
                                    key={response._id}
                                    onClick={() => setSelectedProposal(response)}
                                    className="group flex items-center gap-4 p-4 hover:bg-slate-50 cursor-pointer transition-colors"
                                >
                                    <div className="flex-shrink-0 w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold">
                                        {response.vendorId.name.charAt(0)}
                                    </div>

                                    <div className="flex-1 min-w-0 grid grid-cols-12 gap-4 items-center">
                                        <div className="col-span-3 font-medium text-slate-900 truncate">
                                            {response.vendorId.name}
                                        </div>
                                        <div className="col-span-6 text-slate-600 truncate text-sm">
                                            <span className="font-medium text-slate-900 mr-2">
                                                {response.price != null ? `₹ ${response.price.toLocaleString()}` : 'Price N/A'}
                                            </span>
                                            {notesPreview ? `— ${notesPreview.substring(0, 60)}${notesPreview.length > 60 ? '...' : ''}` : ''}
                                        </div>
                                        <div className="col-span-3 flex items-center justify-end gap-3 text-sm text-slate-400">
                                            <span>
                                                {response.createdAt
                                                    ? format(new Date(response.createdAt), 'MMM d, h:mm a')
                                                    : ''}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}
