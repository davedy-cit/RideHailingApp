// Payment Page - Feature #6 Step 6.9
// Page for processing payment for a completed ride with payment method selection

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { paymentApi } from '../../services/paymentApi';
import { rideApi } from '../../services/rideApi';
import type { PaymentMethod } from '../../types';
import { PaymentMethodSelector } from '../../components/common/PaymentMethodSelector';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CardHeader } from '../../components/ui/Card';
import { CardContent } from '../../components/ui/Card';
import { CardFooter } from '../../components/ui/Card';
import { useToast } from '../../contexts/ToastContext';

export const PaymentPage: React.FC = () => {
  const navigate = useNavigate();
  const { rideId } = useParams<{ rideId?: string }>();
  const { showToast } = useToast();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('wallet');
  const [processing, setProcessing] = useState(false);
  const [rideAmount, setRideAmount] = useState<string>('');
  const [rideStatus, setRideStatus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fetchRideDetails = useCallback(async () => {
    if (!rideId) return;
    try {
      const response = await rideApi.getRide(rideId);
      const ride = response.ride;
      // Guard: only allow payment on completed rides (UML activity diagram: payment follows trip completion)
      if (ride.status !== 'completed') {
        setError('Payment is only available for completed rides.');
        setRideAmount('0.00');
        setRideStatus(ride.status);
        return;
      }
      // Use final_fare if available, otherwise total_fare, otherwise fare_estimate
      const amount = ride.final_fare || ride.total_fare || ride.fare_estimate || '0.00';
      setRideAmount(amount);
      setRideStatus(ride.status);
    } catch (error) {
      // Silently ignore - we'll proceed with manual entry
      setRideAmount('0.00');
    }
  }, [rideId]);

  useEffect(() => {
    fetchRideDetails();
  }, [fetchRideDetails]);

  // WebSocket connection for real-time ride status updates so the payment page
  // re-fetches when the driver ends the ride (status -> completed).
  useEffect(() => {
    if (!rideId) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = localStorage.getItem('access_token');
    const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const wsHost = isDev ? 'localhost:8000' : window.location.host;
    const wsUrl = token
      ? `${protocol}//${wsHost}/ws/ride/${rideId}/?token=${token}`
      : `${protocol}//${wsHost}/ws/ride/${rideId}/`;
    let ws: WebSocket | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 10;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log(`[PaymentPage] WebSocket connected: ride ${rideId}`);
        reconnectAttempts = 0;
      };

      ws.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'status_changed') {
            console.log(`[PaymentPage] Status changed: ${data.status}, reloading ride`);
            fetchRideDetails();
          }
        } catch (err) {
          console.error('[PaymentPage] Failed to parse WebSocket message:', err);
        }
      };

      ws.onclose = () => {
        if (isMounted && reconnectAttempts < maxReconnectAttempts) {
          reconnectAttempts++;
          const delay = Math.min(1000 * 2 ** (reconnectAttempts - 1), 30000);
          if (reconnectTimeout) clearTimeout(reconnectTimeout);
          reconnectTimeout = setTimeout(connect, delay);
        }
      };

      ws.onerror = (err) => {
        console.error('[PaymentPage] WebSocket error:', err);
        if (isMounted && reconnectAttempts < maxReconnectAttempts) {
          reconnectAttempts++;
          const delay = Math.min(1000 * 2 ** (reconnectAttempts - 1), 30000);
          if (reconnectTimeout) clearTimeout(reconnectTimeout);
          reconnectTimeout = setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, [fetchRideDetails, rideId]);

  const handleProcessPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rideId) {
      setError('Ride ID is required.');
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      await paymentApi.processPayment({
        ride_id: rideId,
        payment_method: paymentMethod,
      });
      showToast({ type: 'success', title: 'Payment processed successfully.' });
      navigate(`/passenger/rides/${rideId}?from=payment`);
    } catch (error: any) {
      setError(error.response?.data?.error?.message || 'Failed to process payment.');
      showToast({ type: 'error', title: error.response?.data?.error?.message || 'Failed to process payment.' });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Process Payment</h1>
          <p className="text-gray-600 mt-1">
            Select a payment method to pay for your completed ride.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/passenger/dashboard')} leftIcon={<ArrowLeft className="w-4 h-4" />}>
          Back to Dashboard
        </Button>
        <Button onClick={() => navigate(-1)} variant="outline">
          Back to Ride Details
        </Button>
      </div>

      <Card>
        <CardHeader
          title={`Payment for Ride #${rideId?.slice(0, 8)}...`}
          subtitle="Securely pay your ride fare using your preferred method"
        />
        <CardContent>
          <div className="space-y-6">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Ride Amount</label>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold text-gray-900">₱</span>
                <span className="text-2xl font-bold text-gray-900">{rideAmount || '0.00'}</span>
              </div>
              <p className="text-xs text-gray-500">
                Total fare for your completed ride.
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Payment Method</label>
              <PaymentMethodSelector
                value={paymentMethod}
                onChange={setPaymentMethod}
              />
            </div>

            {paymentMethod === 'wallet' && (
              <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
                <p className="text-sm text-blue-800">
                  You will pay using your wallet balance. Make sure you have sufficient funds.
                </p>
              </div>
            )}

            {error && (
              <div className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                {error}
              </div>
            )}
          </div>
        </CardContent>
        <CardFooter>
          <Button
            onClick={handleProcessPayment}
            disabled={processing || rideStatus !== 'completed'}
            className="w-full"
          >
            {processing
              ? 'Processing Payment...'
              : rideStatus !== 'completed'
                ? 'Pay Now — Ride Not Completed'
                : 'Pay Now'}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

export default PaymentPage;
