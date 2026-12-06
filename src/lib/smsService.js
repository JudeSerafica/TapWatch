/**
 * SMS Service for TapWatch
 * Integrates with Semaphore SMS API (Philippine SMS Provider)
 *
 * The Semaphore API key lives ONLY on the server (SEMAPHORE_API_KEY). The
 * browser calls our own /api/sms/send, which checks that the caller is
 * barangay staff (admin/responder) before sending. Never put the key in a
 * VITE_* variable — those are bundled into the web app and APK.
 */

import { secureFetch } from './secureApi'
import { supabase } from './supabase'

async function callSmsApi(body) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) return { success: false, error: 'Not signed in' }

  const { ok, data } = await secureFetch('/api/sms/send', body, { token: session.access_token })
  if (!ok) return { success: false, error: data?.error || 'SMS sending failed' }
  return { success: true, ...data }
}

/**
 * Send SMS to one number (via /api/sms/send)
 */
export const sendSMS = async (phoneNumber, message) => {
  try {
    const result = await callSmsApi({ numbers: [phoneNumber], message })
    if (!result.success) console.error('❌ SMS sending failed:', result.error)
    return result
  } catch (error) {
    console.error('❌ SMS service error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Send the same SMS to multiple recipients in one request
 */
export const sendBulkSMS = async (phoneNumbers, message) => {
  try {
    const numbers = (phoneNumbers || []).filter(Boolean)
    if (numbers.length === 0) return { success: true, successful: 0, failed: 0 }

    const result = await callSmsApi({ numbers, message })
    const successful = result.success ? result.sent ?? numbers.length : 0
    const failed = numbers.length - successful

    console.log(`📊 Bulk SMS: ${successful} sent, ${failed} failed`)
    return { ...result, successful, failed }
  } catch (error) {
    console.error('❌ Bulk SMS error:', error)
    return { success: false, error: error.message }
  }
}

/**
 * Format phone number for PH format
 * Input: +639171234567, 639171234567, 09171234567
 * Output: 09171234567
 */
export const formatPhoneNumber = (phone) => {
  if (!phone) return ''
  
  // Remove all non-digit characters
  let cleaned = phone.replace(/\D/g, '')
  
  // Remove country code if present
  if (cleaned.startsWith('63')) {
    cleaned = '0' + cleaned.substring(2)
  }
  
  // Ensure starts with 0
  if (!cleaned.startsWith('0')) {
    cleaned = '0' + cleaned
  }
  
  return cleaned
}

/**
 * SMS Templates
 */
export const SMSTemplates = {
  // OTP Verification
  otp: (code) => `TapWatch OTP: ${code}. Valid for 10 minutes. Do not share this code.`,

  // SOS Emergency Alert
  sosAlert: (reporterName, location, contact) => 
    `🚨 EMERGENCY SOS! ${reporterName} needs immediate help at ${location}. Contact: ${contact}. Respond now!`,

  // Incident Status Update
  statusUpdate: (incidentType, status, location) =>
    `TapWatch: Your ${incidentType} report at ${location} is now ${status.toUpperCase()}.`,

  // New Incident Alert (for admins)
  newIncident: (type, location, reporter) =>
    `🚨 NEW ${type.toUpperCase()} at ${location}. Reporter: ${reporter}. Check TapWatch now.`,

  // Incident Assigned
  incidentAssigned: (type, location) =>
    `You've been assigned to ${type} incident at ${location}. Check TapWatch for details.`,

  // Incident Resolved
  incidentResolved: (incidentType) =>
    `✅ Your ${incidentType} report has been resolved. Thank you for reporting!`,

  // Community Alert
  communityAlert: (type, location) =>
    `⚠️ ALERT: ${type.toUpperCase()} incident at ${location}. Stay safe. -TapWatch`,

  // Follow-up Request
  followUpRequest: (incidentType) =>
    `TapWatch: Officials need more info on your ${incidentType} report. Please check the app.`,

  // Responder Dispatch
  responderDispatch: (type, location, urgency) =>
    `🚨 DISPATCH ${urgency.toUpperCase()}: ${type} at ${location}. Respond immediately.`,
}

/**
 * Send OTP via SMS
 */
export const sendOTPSMS = async (phoneNumber, otpCode) => {
  const message = SMSTemplates.otp(otpCode)
  return await sendSMS(phoneNumber, message)
}

/**
 * Send SOS Alert to multiple responders
 */
export const sendSOSAlertSMS = async (responderPhones, reporterName, location, contact) => {
  const message = SMSTemplates.sosAlert(reporterName, location, contact)
  return await sendBulkSMS(responderPhones, message)
}

/**
 * Notify admin of new incident
 */
export const notifyAdminSMS = async (adminPhones, incidentType, location, reporterName) => {
  const message = SMSTemplates.newIncident(incidentType, location, reporterName)
  return await sendBulkSMS(adminPhones, message)
}

/**
 * Send incident status update to reporter
 */
export const sendStatusUpdateSMS = async (reporterPhone, incidentType, status, location) => {
  const message = SMSTemplates.statusUpdate(incidentType, status, location)
  return await sendSMS(reporterPhone, message)
}

/**
 * Send community alert to residents in area
 */
export const sendCommunityAlertSMS = async (residentPhones, incidentType, location) => {
  const message = SMSTemplates.communityAlert(incidentType, location)
  return await sendBulkSMS(residentPhones, message)
}

/**
 * Get admin phone numbers from database
 */
export const getAdminPhoneNumbers = async () => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('phone')
      .eq('role', 'admin')
      .not('phone', 'is', null)

    if (error) throw error
    return data.map(profile => profile.phone)
  } catch (error) {
    console.error('Error fetching admin phones:', error)
    return []
  }
}

/**
 * Get responder phone numbers by type
 */
export const getResponderPhones = async (incidentType) => {
  try {
    
    // Get responders that handle this incident type
    const { data, error } = await supabase
      .from('responders')
      .select('phone')
      .contains('incident_types', [incidentType])
      .eq('is_active', true)
      .not('phone', 'is', null)

    if (error) throw error
    return data.map(responder => responder.phone)
  } catch (error) {
    console.error('Error fetching responder phones:', error)
    return []
  }
}

/**
 * Check SMS balance (admin only, via /api/sms/send)
 */
export const checkSMSBalance = async () => {
  try {
    return await callSmsApi({ action: 'balance' })
  } catch (error) {
    return { success: false, error: error.message }
  }
}
