import React, { useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  View,
  Platform,
  Text,
  Alert,
  TouchableOpacity,
  StatusBar,
  BackHandler,
  ActivityIndicator,
  Modal,
  ScrollView,
  Image,
} from 'react-native';
import WebView from 'react-native-webview';
import { request, requestMultiple, PERMISSIONS, RESULTS, openSettings } from 'react-native-permissions';

const MeonFaceVerification = ({
  clientId,
  clientSecret,
  onSuccess,
  onError,
  onClose,
  customStyles = {},
  showHeader = true,
  headerTitle = 'Face Verification',
  baseURL = 'https://face-finder.meon.co.in',
  autoRequestPermissions = true,
  verificationConfig = {
    check_location: false,
    capture_video: false,
    match_face: false,
    read_script: false,
    text_script: "Please complete the verification process",
    video_time: 10,
    image_to_be_match: ""
  }
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [webViewLoading, setWebViewLoading] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [error, setError] = useState(null);
  const [webViewRendered, setWebViewRendered] = useState(false);
  const [verificationUrl, setVerificationUrl] = useState(null);
  const [transactionId, setTransactionId] = useState(null);
  const [showResultModal, setShowResultModal] = useState(false);
  const [resultData, setResultData] = useState(null);
  const [isProcessingComplete, setIsProcessingComplete] = useState(false);
  const [permissionsGranted, setPermissionsGranted] = useState(false);

  const webViewRef = useRef(null);

  // Check if this is Normal Face Verification (match_face: false)
  const isNormalVerification = verificationConfig.match_face === false;

  useEffect(() => {
    if (!clientId || !clientSecret) {
      const errorMsg = 'clientId and clientSecret are required';
      setError(errorMsg);
      onError?.(errorMsg);
    } else {
      initializeFaceVerification();
    }
  }, [clientId, clientSecret]);

  const requestPermissions = async () => {
    try {
      console.log('[FaceVerification] Requesting permissions...');

      if (Platform.OS === 'android') {
        const permissions = [
          PERMISSIONS.ANDROID.CAMERA,
          PERMISSIONS.ANDROID.RECORD_AUDIO,
          PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION,
        ];

        const results = await requestMultiple(permissions);
        const allGranted = Object.values(results).every(result => result === RESULTS.GRANTED);

        if (allGranted) {
          console.log('[FaceVerification] All permissions granted');
          setPermissionsGranted(true);
          return true;
        } else {
          handlePermissionDenied(results);
          return false;
        }
      } else {
        const cameraResult = await request(PERMISSIONS.IOS.CAMERA);
        const microphoneResult = await request(PERMISSIONS.IOS.MICROPHONE);
        const locationResult = await request(PERMISSIONS.IOS.LOCATION_WHEN_IN_USE);

        if (cameraResult === RESULTS.GRANTED && microphoneResult === RESULTS.GRANTED && locationResult === RESULTS.GRANTED) {
          console.log('[FaceVerification] All iOS permissions granted');
          setPermissionsGranted(true);
          return true;
        } else {
          handlePermissionDenied({ camera: cameraResult, microphone: microphoneResult, location: locationResult });
          return false;
        }
      }
    } catch (error) {
      console.error('[FaceVerification] Error requesting permissions:', error);
      Alert.alert('Permission Error', 'Failed to request permissions. Please try again.', [{ text: 'OK' }]);
      return false;
    }
  };

  const handlePermissionDenied = (results) => {
    const deniedPermissions = [];

    if (Platform.OS === 'android') {
      if (results[PERMISSIONS.ANDROID.CAMERA] !== RESULTS.GRANTED) deniedPermissions.push('Camera');
      if (results[PERMISSIONS.ANDROID.RECORD_AUDIO] !== RESULTS.GRANTED) deniedPermissions.push('Microphone');
      if (results[PERMISSIONS.ANDROID.ACCESS_FINE_LOCATION] !== RESULTS.GRANTED) deniedPermissions.push('Location');
    } else {
      if (results.camera !== RESULTS.GRANTED) deniedPermissions.push('Camera');
      if (results.microphone !== RESULTS.GRANTED) deniedPermissions.push('Microphone');
      if (results.location !== RESULTS.GRANTED) deniedPermissions.push('Location');
    }

    if (deniedPermissions.length > 0) {
      Alert.alert(
        'Permissions Required',
        `Face verification requires ${deniedPermissions.join(', ')} permission(s) to continue.`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => onClose?.() },
          { text: 'Open Settings', onPress: () => openSettings() },
          { text: 'Retry', onPress: () => requestPermissions() },
        ]
      );
    }
  };

  const generateToken = async () => {
    try {
      const response = await fetch(`${baseURL}/backend/generate_token_for_ipv_credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret })
      });
      const data = await response.json();
      console.log('[FaceVerification] Token generated:', data);
      if (data.code === 200 && data.success && data.data.token) return data;
      throw new Error(data.msg || 'Failed to generate token');
    } catch (error) {
      console.error('[FaceVerification] Token error:', error);
      throw error;
    }
  };

  const initiateRequest = async (token) => {
    try {
      const response = await fetch(`${baseURL}/backend/initiate_request`, {
        method: 'POST',
        headers: { 'token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify(verificationConfig)
      });
      const data = await response.json();
      console.log('[FaceVerification] Request initiated:', data);
      if (data.code === 200 && data.success && data.data.url && data.data.transaction_id) return data;
      throw new Error(data.msg || 'Failed to initiate request');
    } catch (error) {
      console.error('[FaceVerification] Initiate error:', error);
      throw error;
    }
  };

  const generateTokenWithTransaction = async (txnId) => {
    try {
      const response = await fetch(`${baseURL}/backend/generate_token_for_ipv_credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, transaction_id: txnId })
      });
      const data = await response.json();
      console.log('[FaceVerification] Token with transaction:', data);
      if (data.code === 200 && data.success && data.data.token) return data;
      throw new Error(data.msg || 'Failed to generate token');
    } catch (error) {
      console.error('[FaceVerification] Token transaction error:', error);
      throw error;
    }
  };

  const exportData = async (token) => {
    try {
      const response = await fetch(`${baseURL}/backend/export_data`, {
        method: 'GET',
        headers: { 'token': token, 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      console.log('[FaceVerification] Data exported:', data);
      if (data.code === 200 && data.success && data.data) return data;
      throw new Error(data.msg || 'Failed to export data');
    } catch (error) {
      console.error('[FaceVerification] Export error:', error);
      throw error;
    }
  };

  const initializeFaceVerification = async () => {
    try {
      setIsLoading(true);

      if (autoRequestPermissions) {
        const permissionsOk = await requestPermissions();
        if (!permissionsOk) {
          setIsLoading(false);
          return;
        }
      }

      const tokenData = await generateToken();
      const initiateData = await initiateRequest(tokenData.data.token);

      setVerificationUrl(initiateData.data.url);
      setTransactionId(initiateData.data.transaction_id);
      setIsLoading(false);
    } catch (error) {
      const errorMsg = error.message || 'Failed to initialize face verification';
      setError(errorMsg);
      onError?.(errorMsg);
      setIsLoading(false);
    }
  };

  const handleVerificationCompletion = async () => {
    if (isProcessingComplete) return;

    try {
      setIsProcessingComplete(true);
      setWebViewLoading(true);

      console.log('[FaceVerification] Processing completion...');

      const tokenData = await generateTokenWithTransaction(transactionId);
      const exportResult = await exportData(tokenData.data.token);

      if (exportResult.code === 200 && exportResult.success) {
        setResultData(exportResult.data);
        setShowResultModal(true);
        onSuccess?.(exportResult.data);
      } else {
        Alert.alert('Error', 'Verification completed but failed to export data.', [
          { text: 'OK', onPress: () => onClose?.() }
        ]);
      }
    } catch (error) {
      console.error('[FaceVerification] Completion error:', error);
      Alert.alert('Error', 'An error occurred while processing verification data.', [
        { text: 'OK', onPress: () => onClose?.() }
      ]);
    } finally {
      setWebViewLoading(false);
    }
  };

  const handleShouldStartLoadWithRequest = (request) => {
    console.log('[FaceVerification] URL loading:', request.url);

    if ((request.url.includes('success') || request.url.includes('complete') || request.url.includes('finished')) && !isProcessingComplete) {
      handleVerificationCompletion();
      return false;
    }
    return true;
  };

  const handleNavigationStateChange = (navState) => {
    setCanGoBack(navState.canGoBack);
    setWebViewLoading(navState.loading);
  };

  const handleBackPress = () => {
    if (canGoBack && webViewRef.current) {
      webViewRef.current.goBack();
    } else {
      Alert.alert('Exit Verification', 'Are you sure you want to exit?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Exit', onPress: () => onClose?.() }
      ]);
    }
  };

  const handleClose = () => {
    Alert.alert('Close Verification', 'Are you sure you want to close?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Close', onPress: () => onClose?.() }
    ]);
  };

  const handleCompletePress = () => {
    setShowResultModal(false);
    setTimeout(() => onClose?.(), 300);
  };

  useEffect(() => {
    const onBackPress = () => {
      if (canGoBack && webViewRef.current && webViewRendered) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => backHandler.remove();
  }, [canGoBack, webViewRendered]);

  const permissionInjectionScript = `
    (function() {
      const storePermission = (name, state) => { 
        try { 
          sessionStorage.setItem('permission_' + name, state); 
          localStorage.setItem('permission_' + name, state); 
          console.log('[FaceVerification] Permission stored:', name, state);
        } catch(e) { 
          console.error('[FaceVerification] Storage error:', e);
        } 
      };
      
      const permissions = ['camera', 'microphone', 'geolocation'];
      const permissionsGranted = ${permissionsGranted};
      
      permissions.forEach(p => storePermission(p, permissionsGranted ? 'granted' : 'denied'));
      
      if (navigator.permissions?.query) {
        const originalQuery = navigator.permissions.query;
        navigator.permissions.query = function(desc) {
          console.log('[FaceVerification] Permission query:', desc.name);
          if (permissions.includes(desc.name)) {
            return Promise.resolve({ 
              state: permissionsGranted ? 'granted' : 'denied', 
              onchange: null 
            });
          }
          return originalQuery.call(this, desc);
        };
      }
      
      if (navigator.mediaDevices?.getUserMedia) {
        const originalGetUserMedia = navigator.mediaDevices.getUserMedia;
        navigator.mediaDevices.getUserMedia = function(constraints) {
          console.log('[FaceVerification] getUserMedia called:', constraints);
          if (!permissionsGranted) {
            return Promise.reject(new Error('Permissions not granted'));
          }
          if (constraints.video) storePermission('camera', 'granted');
          if (constraints.audio) storePermission('microphone', 'granted');
          return originalGetUserMedia.call(this, constraints);
        };
      }
      
      if (navigator.geolocation?.getCurrentPosition) {
        const originalGetPosition = navigator.geolocation.getCurrentPosition;
        navigator.geolocation.getCurrentPosition = function(success, error, options) {
          console.log('[FaceVerification] Geolocation requested');
          if (!permissionsGranted) {
            if (error) error({ code: 1, message: 'Permission denied' });
            return;
          }
          storePermission('geolocation', 'granted');
          return originalGetPosition.call(this, success, error, options);
        };
      }
      
      window.addEventListener('load', function() {
        console.log('[FaceVerification] Page loaded, permissions:', permissionsGranted);
        if (permissionsGranted) {
          permissions.forEach(p => storePermission(p, 'granted'));
        }
      });
      
      console.log('[FaceVerification] Permission script initialized');
    })();
    true;
  `;

  // Check if verification is successful
  const isVerificationSuccessful = () => {
    // For Normal Face Verification (match_face: false), always show as verified
    if (isNormalVerification) {
      return true;
    }
    
    // For Image Match verification, check faces_matched status
    return resultData?.faces_matched === true || resultData?.faces_matched === "";
  };

  console.log('[FaceVerification] faces_matched:', resultData?.faces_matched);
  console.log('[FaceVerification] resultData:', resultData);
  console.log('[FaceVerification] isNormalVerification:', isNormalVerification);

  const renderResultModal = () => {
    if (!resultData || !showResultModal) return null;

    const isSuccess = isVerificationSuccessful();

    return (
      <Modal visible={showResultModal} animationType="slide" transparent={false} onRequestClose={() => setShowResultModal(false)}>
        <View style={[styles.modalContainer, customStyles.modalContainer]}>
          <StatusBar barStyle="dark-content" backgroundColor="#fff" />

          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Verification Complete</Text>
            <Text style={styles.modalSubtitle}>Your face verification has been successfully completed</Text>
          </View>

          <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Face Images Comparison */}
            <View style={styles.imagesComparisonContainer}>
              {/* Captured Image - Always show */}
              <View style={styles.imageWrapper}>
                <Text style={styles.imageLabel}>Captured Image</Text>
                {resultData?.image ? (
                  <Image source={{ uri: resultData.image }} style={styles.profileImage} resizeMode="cover" />
                ) : (
                  <View style={[styles.profileImage, styles.placeholderImage]}>
                    <Text style={styles.placeholderText}>No Image</Text>
                  </View>
                )}
              </View>

              {/* Reference Image - Only show for Image Match verification */}
              {!isNormalVerification && resultData?.image_to_be_matched && (
                <View style={styles.imageWrapper}>
                  <Text style={styles.imageLabel}>Reference Image</Text>
                  <Image source={{ uri: resultData.image_to_be_matched }} style={styles.profileImage} resizeMode="cover" />
                </View>
              )}
            </View>

            {/* Verification Status - Only show for Image Match verification */}
            {!isNormalVerification && (
              <View style={styles.statusContainer}>
                <Text style={styles.label}>Verification Status</Text>
                <View style={[
                  styles.statusBox,
                  isSuccess ? styles.successBox : styles.failureBox
                ]}>
                  <Text style={[
                    styles.statusText,
                    isSuccess ? styles.successText : styles.failureText
                  ]}>
                    {isSuccess ? '✓ Verified Successfully' : '✗ Face Mismatch'}
                  </Text>
                </View>
              </View>
            )}

            {/* Verification Details */}
            <View style={styles.detailsContainer}>
              {resultData?.location && (
                <View style={styles.singleRow}>
                  <Text style={styles.label}>Location</Text>
                  <View style={[styles.inputBox, styles.addressBox]}>
                    <Text style={styles.inputText}>{resultData.location}</Text>
                  </View>
                </View>
              )}

              <View style={styles.row}>
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Latitude</Text>
                  <View style={styles.inputBox}>
                    <Text style={styles.inputText}>{resultData?.latitude || 'N/A'}</Text>
                  </View>
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Longitude</Text>
                  <View style={styles.inputBox}>
                    <Text style={styles.inputText}>{resultData?.longitude || 'N/A'}</Text>
                  </View>
                </View>
              </View>

              {resultData?.timestamp && (
                <View style={styles.singleRow}>
                  <Text style={styles.label}>Timestamp</Text>
                  <View style={styles.inputBox}>
                    <Text style={styles.inputText}>{new Date(resultData.timestamp).toLocaleString()}</Text>
                  </View>
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[
                styles.completeButton,
                isSuccess ? styles.successButton : styles.retryButton
              ]}
              onPress={handleCompletePress}
              activeOpacity={0.8}
            >
              <Text style={styles.completeButtonText}>
                {isSuccess ? 'Continue' : 'Retry Verification'}
              </Text>
            </TouchableOpacity>
          </View>
          
        </View>
      </Modal>
    );
  };

  const renderHeader = () => {
    if (!showHeader) return null;

    return (
      <View style={[styles.headerContainer, customStyles.header]}>
        <StatusBar barStyle="dark-content" backgroundColor="#fff" />

        <TouchableOpacity style={styles.headerButton} onPress={handleBackPress} activeOpacity={0.7}>
          <Text style={styles.headerButtonText}>←</Text>
        </TouchableOpacity>

        <View style={styles.titleContainer}>
          <Text style={[styles.headerTitle, customStyles.headerTitle]} numberOfLines={1}>{headerTitle}</Text>
          <Text style={styles.apiBadge}>Meon SDK</Text>
        </View>

        <TouchableOpacity style={styles.closeButton} onPress={handleClose} activeOpacity={0.7}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#0047AB" />
        <Text style={styles.loadingText}>Initializing Face Verification...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorTitle}>Error</Text>
        <Text style={styles.errorMessage}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => { setError(null); initializeFaceVerification(); }}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!verificationUrl) {
    return (
      <View style={styles.loaderContainer}>
        <Text style={styles.errorText}>Failed to load verification URL</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => initializeFaceVerification()}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, customStyles.container]}>
      {renderHeader()}

      <View style={styles.webViewContainer}>
        {webViewLoading && (
          <View style={styles.webViewLoader}>
            <ActivityIndicator size="small" color="#0047AB" />
            <Text style={styles.loaderText}>Processing...</Text>
          </View>
        )}

        <WebView
          ref={webViewRef}
          source={{ uri: verificationUrl }}
          style={styles.webView}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback={true}
          useWebkit={true}
          onNavigationStateChange={handleNavigationStateChange}
          onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
          onLoadStart={() => setWebViewLoading(true)}
          onLoadEnd={() => {
            setWebViewLoading(false);
            setWebViewRendered(true);
          }}
          onError={(event) => {
            console.error('[FaceVerification] WebView error:', event.nativeEvent);
            setWebViewLoading(false);
          }}
          originWhitelist={['*']}
          allowsFullscreenVideo={true}
          allowsProtectedMediaPlayback={true}
          mixedContentMode="compatibility"
          thirdPartyCookiesEnabled={true}
          userAgent="Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/91.0 Mobile Safari/537.36"
          injectedJavaScript={permissionInjectionScript}
          injectedJavaScriptBeforeContentLoaded={`window.permissionsGranted=${permissionsGranted};console.log('[FaceVerification] Early init');`}
        />
      </View>

      {renderResultModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'ios' ? 50 : 0 },
  headerContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e0e0e0', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
  headerButton: { padding: 8, borderRadius: 20, backgroundColor: 'rgba(0, 0, 0, 0.05)' },
  headerButtonText: { fontSize: 20, color: '#333', fontWeight: 'bold' },
  titleContainer: { flex: 1, alignItems: 'center', marginHorizontal: 12 },
  headerTitle: { fontSize: 18, fontWeight: '600', color: '#333', textAlign: 'center' },
  apiBadge: { fontSize: 10, color: '#0047AB', backgroundColor: '#e3f2fd', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, marginTop: 4 },
  closeButton: { padding: 8, borderRadius: 20, backgroundColor: 'rgba(211, 47, 47, 0.1)' },
  closeButtonText: { fontSize: 20, color: '#d32f2f', fontWeight: 'bold' },
  webViewContainer: { flex: 1, position: 'relative' },
  webView: { flex: 1 },
  webViewLoader: { position: 'absolute', top: '50%', left: '50%', transform: [{ translateX: -50 }, { translateY: -50 }], zIndex: 1000, backgroundColor: 'rgba(255, 255, 255, 0.95)', borderRadius: 15, padding: 20, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  loaderText: { marginTop: 10, fontSize: 14, color: '#666' },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', padding: 20 },
  loadingText: { marginTop: 15, fontSize: 16, color: '#666', textAlign: 'center' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 30 },
  errorTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 10, textAlign: 'center' },
  errorMessage: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 20, lineHeight: 24 },
  errorText: { fontSize: 16, color: '#d32f2f', textAlign: 'center', marginBottom: 20 },
  retryButton: { backgroundColor: '#ff6b6b', paddingHorizontal: 30, paddingVertical: 12, borderRadius: 8 },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  modalContainer: { flex: 1, backgroundColor: '#fff', paddingTop: 30 },
  modalHeader: { alignItems: 'center', paddingTop: 40, paddingBottom: 20, paddingHorizontal: 20 },
  modalTitle: { fontSize: 24, fontWeight: '700', color: '#333', marginBottom: 8 },
  modalSubtitle: { fontSize: 15, color: '#666', textAlign: 'center' },
  modalContent: { flex: 1, paddingHorizontal: 20 },
  scrollContent: { paddingBottom: 20 },
  imagesComparisonContainer: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 20, gap: 10 },
  imageWrapper: { flex: 1, alignItems: 'center' },
  imageLabel: { fontSize: 12, color: '#666', marginBottom: 8, fontWeight: '500' },
  profileImage: { width: 120, height: 120, borderRadius: 8, backgroundColor: '#f5f5f5', borderWidth: 2, borderColor: '#e0e0e0' },
  placeholderImage: { justifyContent: 'center', alignItems: 'center' },
  placeholderText: { fontSize: 14, color: '#999' },
  statusContainer: { marginBottom: 20 },
  statusBox: { padding: 16, borderRadius: 8, alignItems: 'center', borderWidth: 1 },
  successBox: { backgroundColor: '#e8f5e9', borderColor: '#4caf50' },
  failureBox: { backgroundColor: '#ffebee', borderColor: '#f44336' },
  statusText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  successText: { color: '#2e7d32' },
  failureText: { color: '#c62828' },
  detailsContainer: { flex: 1 },
  row: { flexDirection: 'row', marginBottom: 20, justifyContent: 'space-between' },
  singleRow: { marginBottom: 20 },
  inputContainer: { flex: 1, marginHorizontal: 5 },
  label: { fontSize: 14, color: '#666', marginBottom: 8, fontWeight: '500' },
  inputBox: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: '#f9f9f9' },
  addressBox: { minHeight: 50 },
  inputText: { fontSize: 16, color: '#333', fontWeight: '500' },
  buttonContainer: { paddingHorizontal: 20, paddingBottom: 40, paddingTop: 20 },
  completeButton: { backgroundColor: '#000', paddingVertical: 16, width: '70%', alignSelf: 'center', borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  completeButtonText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  successButton: { backgroundColor: '#4caf50' },
});

export default MeonFaceVerification;

